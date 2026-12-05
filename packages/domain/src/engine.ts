import { can } from "./permissions";
import { AssetDraft, AssetLife, AssetPatch, OrderPatch, EXTERNAL_MEMBER_ID, IssueDraft, type Asset, type AssetEvent, type Issue, type Location, type Member, type OrderEvent, type Organization, type WorkOrder } from "./schemas";
import { transitionOrder, type OrderAction, type TransitionError } from "./transitions";
import { conditionLabel, priorityLabel } from "./labels";
import { checkResults, ControlPlanDraft, nextDue, nextOccurrence, scheduleDays, toSeason, type ControlPlan, type ControlRun } from "./controls";
import { checkPlacement, LocationInput, LocationPatch, validateSiteDraft, type SiteProblem } from "./site";
import { cleanAliases } from "./search";
import { dueAtFor } from "./days";
import { AbsenceDraft, AreaEventDraft, ContactDraft, nextRepeatDue, StockItemDraft, type Absence, type AreaEvent, type Contact, type StockItem, type StockMovement } from "./operations";
import type { Command, NewOrderDraft } from "./commands";

/** Foto, wie es Gerät und Server kennen (die Datei selbst liegt im Speicher, nicht hier). */
export interface Attachment { id: string; orgId: string; mime: string; size: number; createdBy: string; createdAt: string; updatedAt: string; version: number }

export interface EntityMap {
  org: Organization; member: Member; location: Location; asset: Asset; assetEvent: AssetEvent; issue: Issue; order: WorkOrder; orderEvent: OrderEvent;
  attachment: Attachment; controlPlan: ControlPlan; controlRun: ControlRun; contact: Contact; stockItem: StockItem; stockMovement: StockMovement; absence: Absence; event: AreaEvent;
}
export type EntityKind = keyof EntityMap;
export const ENTITY_KINDS = ["org", "member", "location", "asset", "assetEvent", "issue", "order", "orderEvent", "attachment", "controlPlan", "controlRun", "contact", "stockItem", "stockMovement", "absence", "event"] as const satisfies readonly EntityKind[];

/** Lesender Zugriff auf den Stand eines Mandanten: auf dem Gerät IndexedDB, auf dem Server Postgres in einer Transaktion. */
export interface Store {
  readonly orgId: string;
  get<K extends EntityKind>(kind: K, id: string): Promise<EntityMap[K] | undefined>;
  /** Alle Einträge, bei denen `field` den Wert hat (ohne Feld: alle). Nur für kleine Mengen gedacht. */
  find<K extends EntityKind>(kind: K, field?: keyof EntityMap[K] & string, value?: unknown): Promise<EntityMap[K][]>;
  /** Nächste freie Inventarnummer. Auf dem Server massgebend; das Gerät zeigt bis zum Abgleich seine eigene. */
  nextAssetNumber(): Promise<number>;
}

/** Eine Änderung. `prev` ist die bisherige Version (Änderung) oder null (neu). */
export interface Write<K extends EntityKind = EntityKind> { kind: K; entity: EntityMap[K]; prev: number | null }

export type RepoError = TransitionError | "notFound" | "forbidden" | "conflict" | "validation";
export type Result<T> = { ok: true; value: T } | { ok: false; error: RepoError; message?: string; problems?: SiteProblem[] };
export const ok = <T>(value: T): Result<T> => ({ ok: true, value });
export const fail = <T = never>(error: RepoError, message?: string, problems?: SiteProblem[]): Result<T> => ({ ok: false, error, message, problems });

export interface ExecContext {
  store: Store;
  actor: Member;
  /** Zeitpunkt der Handlung auf dem Gerät (ISO). Gilt auf Gerät und Server gleich, damit Verläufe übereinstimmen. */
  at: string;
  /** Kennungen für neue Einträge, aus der Kennung der Operation abgeleitet: Gerät und Server erzeugen dieselben. */
  id(): string;
}
export interface Executed { writes: Write[]; value: unknown }

/**
 * Kennungen aus der Operation: dieselbe Operation ergibt auf Gerät und Server dieselben Kennungen.
 * Format einer UUID; die letzten 12 Stellen zählen hoch.
 */
export function idsFor(operationId: string): () => string {
  const head = operationId.toLowerCase().replace(/[^0-9a-f-]/g, "").slice(0, 24).padEnd(24, "0");
  let n = 0;
  return () => `${head}${(++n).toString(16).padStart(12, "0")}`;
}

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/**
 * Führt einen Befehl aus. Reine Logik: liest über den Store, gibt Änderungen zurück, schreibt nichts.
 * Rechte, Statusmaschine und Konflikte werden hier geprüft, auf dem Gerät wie auf dem Server.
 */
export async function execute(cmd: Command, ctx: ExecContext): Promise<Result<Executed>> {
  const { store, actor, at } = ctx;
  if (!actor.active || actor.orgId !== store.orgId) return fail("forbidden");
  const writes: Write[] = [];
  const base = () => ({ id: ctx.id(), orgId: store.orgId, createdAt: at, updatedAt: at, version: 0 });
  const insert = <K extends EntityKind>(kind: K, entity: EntityMap[K]) => { writes.push({ kind, entity, prev: null } as Write); return entity; };
  const update = <K extends EntityKind>(kind: K, before: EntityMap[K], patch: Partial<EntityMap[K]>) => {
    const entity = { ...before, ...patch, version: before.version + 1, updatedAt: at } as EntityMap[K];
    writes.push({ kind, entity, prev: before.version } as Write);
    return entity;
  };
  const done = (value: unknown): Result<Executed> => ok({ writes, value });
  const allowed = (p: Parameters<typeof can>[1]) => can(actor.role, p);
  const orderEvent = (o: WorkOrder, action: string, from: WorkOrder["status"] | null, note: string | null): OrderEvent =>
    insert("orderEvent", { ...base(), orderId: o.id, action, fromStatus: from, toStatus: o.status, actorId: actor.id, note });
  const assetEvent = (assetId: string, type: AssetEvent["type"], summary: string, relatedOrderId: string | null = null) =>
    insert("assetEvent", { ...base(), assetId, type, summary, actorId: actor.id, relatedOrderId });
  const newOrder = (p: Pick<WorkOrder, "title" | "locationId" | "assetId" | "priority" | "sourceIssueId" | "ownerId" | "dueAt"> & Partial<Pick<WorkOrder, "repeat" | "repeatOf">>): WorkOrder => ({
    ...base(), ...p, status: p.ownerId ? "assigned" : "open", blockedReason: null, completionSummary: null, evidencePhotoIds: [], reviewedById: null, cancelReason: null,
    repeat: p.repeat ?? null, repeatOf: p.repeatOf ?? null, waitContactId: null, waitUntil: null,
  });
  const activeOwner = async (ownerId: string | null) => {
    if (!ownerId) return true;
    const m = await store.get("member", ownerId);
    return !!m?.active;
  };
  const photosExist = async (ids: string[]) => {
    for (const p of ids) if (!(await store.get("attachment", p))) return false;
    return true;
  };
  const location = (id: string) => store.get("location", id);
  const planProblem = async (d: ControlPlanDraft): Promise<Result<Executed> | null> => {
    if (!(await location(d.locationId))) return fail("notFound", "Diesen Ort gibt es nicht mehr");
    if (d.assetId && !(await store.get("asset", d.assetId))) return fail("notFound", "Objekt unbekannt");
    if (!(await activeOwner(d.ownerId ?? null))) return fail("ownerInactive");
    if (Number.isNaN(new Date(d.firstDueAt).getTime())) return fail("validation", "Erste Fälligkeit fehlt");
    if (d.schedule && (!!d.schedule.seasonFrom !== !!d.schedule.seasonTo)) return fail("validation", "Saison braucht Anfang und Ende");
    return null;
  };
  const planFields = (d: ControlPlanDraft) => ({
    name: d.name.trim(), kind: d.items.length === 0 ? ("work" as const) : d.kind === "work" ? ("technical" as const) : d.kind, locationId: d.locationId,
    intervalDays: d.schedule ? scheduleDays(d.schedule) : d.intervalDays,
    items: d.items.map((it) => ({ ...it, text: it.text.trim() })), schedule: d.schedule ?? null,
    estimateMinutes: d.estimateMinutes ?? null, ownerId: d.ownerId ?? null, assetId: d.assetId ?? null,
  });

  switch (cmd.type) {
    case "site.create": {
      if (!allowed("site.configure")) return fail("forbidden");
      const check = validateSiteDraft(cmd.draft, await store.find("location"));
      if (!check.ok) return fail("validation", check.problems[0]?.message, check.problems);
      const d = check.value;
      const site = insert("location", {
        ...base(), parentId: null, type: "site", name: d.name, code: d.code, archivedAt: null,
        egid: null, point: d.point, addresses: d.address ? [d.address] : [], geoSource: d.point ? "gwr" : null, geoRetrievedAt: d.point ? at : null, aliases: [], reportToken: null,
      });
      const children = [
        ...d.buildings.map((b) => insert("location", {
          ...base(), parentId: site.id, type: "building", name: b.name, code: b.code, archivedAt: null,
          egid: b.egid, point: b.point, addresses: b.addresses, geoSource: b.geoSource, geoRetrievedAt: b.geoSource === "gwr" ? at : null, aliases: [], reportToken: null,
        })),
        ...d.zones.map((z) => insert("location", {
          ...base(), parentId: site.id, type: "zone", name: z.name, code: z.code, archivedAt: null,
          egid: null, point: null, addresses: [], geoSource: null, geoRetrievedAt: null, aliases: [], reportToken: null,
        })),
      ];
      return done({ site, children });
    }

    case "location.aliases": {
      if (!allowed("location.name")) return fail("forbidden");
      const loc = await location(cmd.locationId);
      if (!loc) return fail("notFound");
      if (loc.version !== cmd.expectedVersion) return fail("conflict", "Der Ort wurde inzwischen geändert. Bitte neu laden.");
      const clean = cleanAliases(cmd.aliases, loc);
      if (!clean.ok) return fail("validation", clean.message);
      return done(update("location", loc, { aliases: clean.value }));
    }

    case "location.reportToken": {
      if (!allowed("location.qr")) return fail("forbidden");
      const loc = await location(cmd.locationId);
      if (!loc) return fail("notFound");
      if (loc.version !== cmd.expectedVersion) return fail("conflict", "Der Ort wurde inzwischen geändert. Bitte neu laden.");
      return done(update("location", loc, { reportToken: cmd.token }));
    }

    case "org.settings": {
      if (!allowed("site.configure")) return fail("forbidden");
      const org = await store.get("org", store.orgId);
      if (!org) return fail("notFound");
      if (org.version !== cmd.expectedVersion) return fail("conflict", "Die Einstellungen wurden inzwischen geändert.");
      return done(update("org", org, { ...(cmd.dayEnd !== undefined ? { dayEnd: cmd.dayEnd } : {}), ...(cmd.name !== undefined ? { name: cmd.name.trim() } : {}) }));
    }

    case "location.create": {
      const parsed = LocationInput.safeParse(cmd.input);
      if (!parsed.success) return fail("validation", parsed.error.issues[0]?.message);
      const d = parsed.data;
      // Gebäude und Aussenzonen gehören zur Leitung, Räume und Plätze darf auch die Hauswartung anlegen.
      if (!allowed(d.type === "room" || d.type === "floor" ? "location.edit" : "site.configure")) return fail("forbidden");
      const all = await store.find("location");
      const problem = checkPlacement(d.type, d.code, d.parentId, all, null);
      if (problem) return fail("validation", problem);
      if (d.egid && all.some((l) => !l.archivedAt && l.egid === d.egid)) return fail("validation", "Dieses Gebäude ist bereits erfasst");
      const loc = insert("location", {
        ...base(), parentId: d.parentId, type: d.type, name: d.name, code: d.code.trim(), archivedAt: null,
        egid: d.type === "building" ? d.egid ?? null : null, point: d.point ?? null, addresses: d.addresses ?? [],
        geoSource: d.egid ? "gwr" : d.point ? "manual" : null, geoRetrievedAt: d.egid ? at : null, aliases: [], reportToken: null,
      });
      return done(loc);
    }

    case "location.update": {
      const parsed = LocationPatch.safeParse(cmd.patch);
      if (!parsed.success) return fail("validation", parsed.error.issues[0]?.message);
      const p = parsed.data;
      const loc = await location(cmd.locationId);
      if (!loc) return fail("notFound");
      if (!allowed(loc.type === "room" || loc.type === "floor" ? "location.edit" : "site.configure")) return fail("forbidden");
      if (loc.version !== cmd.expectedVersion) return fail("conflict", "Der Ort wurde inzwischen geändert. Bitte neu laden.");
      const all = await store.find("location");
      if (p.archived === true && !loc.archivedAt) {
        // Archivieren nur ohne Offenes: sonst verlieren Aufträge, Geräte oder Material ihren Ort.
        const children = all.filter((l) => l.parentId === loc.id && !l.archivedAt).length;
        const orders = (await store.find("order", "locationId", loc.id)).filter((o) => o.status !== "completed" && o.status !== "cancelled").length;
        const assets = (await store.find("asset", "locationId", loc.id)).filter((a) => a.lifecycle !== "retired").length;
        const plans = (await store.find("controlPlan", "locationId", loc.id)).filter((x) => x.active).length;
        const stock = (await store.find("stockItem", "locationId", loc.id)).filter((x) => !x.archivedAt).length;
        const parts = [children && `${children} Orte darin`, orders && `${orders} offene Aufträge`, assets && `${assets} Objekte`, plans && `${plans} Kontrollen`, stock && `${stock} Material`].filter(Boolean);
        if (loc.type === "site") return fail("validation", "Das Areal selbst lässt sich nicht archivieren");
        if (parts.length) return fail("validation", `Zuerst verschieben oder abschliessen: ${parts.join(", ")}`);
        return done(update("location", loc, { archivedAt: at, reportToken: null }));
      }
      const code = p.code?.trim() ?? loc.code;
      const parentId = p.parentId ?? loc.parentId;
      if (p.code !== undefined || p.parentId !== undefined || p.archived === false) {
        const problem = checkPlacement(loc.type, code, parentId, all, loc);
        if (problem) return fail("validation", problem);
      }
      if (p.egid && all.some((l) => !l.archivedAt && l.id !== loc.id && l.egid === p.egid)) return fail("validation", "Dieses Gebäude ist bereits erfasst");
      if (p.links !== undefined && loc.type !== "site") return fail("validation", "Links gehören zum Areal");
      const next = update("location", loc, {
        ...(p.name !== undefined ? { name: p.name } : {}), code, parentId,
        ...(p.point !== undefined ? { point: p.point, geoSource: p.point ? (p.egid ?? loc.egid ? "gwr" : "manual") : null, geoRetrievedAt: p.point ? at : null } : {}),
        ...(p.addresses !== undefined ? { addresses: p.addresses } : {}),
        ...(p.egid !== undefined && loc.type === "building" ? { egid: p.egid } : {}),
        ...(p.archived === false ? { archivedAt: null } : {}),
        ...(p.links !== undefined ? { links: p.links } : {}),
      });
      return done(next);
    }

    case "asset.create": {
      if (!allowed("asset.create")) return fail("forbidden");
      const parsed = AssetDraft.safeParse(cmd.draft);
      if (!parsed.success) return fail("validation", parsed.error.issues[0]?.message);
      const d = parsed.data;
      if (!(await location(d.locationId))) return fail("notFound", "Diesen Ort gibt es nicht mehr");
      const n = await store.nextAssetNumber();
      const b = base();
      const asset = insert("asset", {
        ...b, ...d, serialNumber: d.serialNumber || null, manufacturer: d.manufacturer || null, notes: d.notes || null,
        acquiredYear: d.acquiredYear ?? null, lifespanYears: d.lifespanYears ?? null,
        assetTag: `INV-${String(n).padStart(4, "0")}`, qrToken: cmd.qrToken,
        assessedAt: d.condition === "unknown" ? null : at, lifecycle: "active",
      });
      assetEvent(asset.id, "created", "Objekt erfasst");
      return done(asset);
    }

    case "asset.assess": {
      if (!allowed("asset.edit")) return fail("forbidden");
      const asset = await store.get("asset", cmd.assetId);
      if (!asset) return fail("notFound");
      if (asset.version !== cmd.expectedVersion) return fail("conflict", "Das Objekt wurde inzwischen geändert. Bitte neu laden.");
      const note = cmd.note?.trim() || null;
      const next = update("asset", asset, { condition: cmd.condition, assessedAt: cmd.condition === "unknown" ? asset.assessedAt : at });
      assetEvent(asset.id, "conditionChanged", `Zustand: ${conditionLabel[cmd.condition]}${note ? ` · ${note}` : ""}`);
      return done(next);
    }

    case "asset.life": {
      if (!allowed("asset.edit")) return fail("forbidden");
      const parsed = AssetLife.safeParse(cmd.life);
      if (!parsed.success) return fail("validation", parsed.error.issues[0]?.message);
      const { acquiredYear, lifespanYears } = parsed.data;
      if (acquiredYear !== null && acquiredYear > new Date(at).getFullYear() + 1) return fail("validation", "Jahr liegt in der Zukunft");
      const asset = await store.get("asset", cmd.assetId);
      if (!asset) return fail("notFound");
      if (asset.version !== cmd.expectedVersion) return fail("conflict", "Das Objekt wurde inzwischen geändert. Bitte neu laden.");
      // Nichts geändert: kein neuer Stand und kein Eintrag in der Historie
      if ((asset.acquiredYear ?? null) === acquiredYear && (asset.lifespanYears ?? null) === lifespanYears) return done(asset);
      const next = update("asset", asset, { acquiredYear, lifespanYears });
      const summary = [acquiredYear !== null ? `Anschaffung ${acquiredYear}` : null, lifespanYears !== null ? `Nutzungsdauer ${lifespanYears} Jahre` : null].filter(Boolean).join(" · ") || "Anschaffung und Nutzungsdauer entfernt";
      assetEvent(asset.id, "edited", summary);
      return done(next);
    }

    case "asset.edit": {
      if (!allowed("asset.edit")) return fail("forbidden");
      const parsed = AssetPatch.safeParse(cmd.patch);
      if (!parsed.success) return fail("validation", parsed.error.issues[0]?.message);
      const p = { ...parsed.data, serialNumber: parsed.data.serialNumber || null, manufacturer: parsed.data.manufacturer || null, notes: parsed.data.notes || null };
      if (p.acquiredYear !== null && p.acquiredYear > new Date(at).getFullYear() + 1) return fail("validation", "Jahr liegt in der Zukunft");
      const asset = await store.get("asset", cmd.assetId);
      if (!asset) return fail("notFound");
      if (asset.version !== cmd.expectedVersion) return fail("conflict", "Das Objekt wurde inzwischen geändert. Bitte neu laden.");
      const target = p.locationId !== asset.locationId ? await location(p.locationId) : null;
      if (p.locationId !== asset.locationId && !target) return fail("notFound", "Diesen Ort gibt es nicht mehr");
      // Die Historie nennt, was sich geändert hat, mit dem neuen Wert. Ein Umzug bekommt einen eigenen Eintrag.
      const label: Record<Exclude<keyof typeof p, "locationId">, string> = { name: "Name", category: "Kategorie", serialNumber: "Seriennummer", manufacturer: "Hersteller", notes: "Notiz", acquiredYear: "Anschaffung", lifespanYears: "Nutzungsdauer" };
      const changed = (Object.keys(label) as (keyof typeof label)[]).filter((k) => (asset[k] ?? null) !== p[k]);
      if (!changed.length && !target) return done(asset);
      const next = update("asset", asset, p);
      if (target) assetEvent(asset.id, "moved", `Umgezogen nach ${target.name}`);
      if (changed.length) assetEvent(asset.id, "edited", changed.map((k) => k === "notes" ? (p.notes ? "Notiz geändert" : "Notiz entfernt") : p[k] === null ? `${label[k]} entfernt` : `${label[k]}: ${p[k]}${k === "lifespanYears" ? " Jahre" : ""}`).join(" · "));
      return done(next);
    }

    case "order.edit": {
      if (!allowed("issue.triage")) return fail("forbidden");
      const parsed = OrderPatch.safeParse(cmd.patch);
      if (!parsed.success) return fail("validation", parsed.error.issues[0]?.message);
      const p = parsed.data;
      const order = await store.get("order", cmd.orderId);
      if (!order) return fail("notFound");
      if (order.version !== cmd.expectedVersion) return fail("conflict", "Der Auftrag wurde inzwischen geändert.");
      if (order.status === "completed" || order.status === "cancelled") return fail("invalidTransition");
      const target = p.locationId !== order.locationId ? await location(p.locationId) : null;
      if (p.locationId !== order.locationId && !target) return fail("notFound", "Diesen Ort gibt es nicht mehr");
      const notes = [
        p.title !== order.title ? `Titel: ${p.title}` : null,
        target ? `Ort: ${target.name}` : null,
        p.priority !== order.priority ? `Dringlichkeit: ${priorityLabel[p.priority]}` : null,
        (p.dueAt ? new Date(p.dueAt).getTime() : null) !== (order.dueAt ? new Date(order.dueAt).getTime() : null) ? (p.dueAt ? "Termin geändert" : "Termin entfernt") : null,
      ].filter(Boolean);
      if (!notes.length) return done(order);
      const next = update("order", order, p);
      orderEvent(next, "edited", order.status, notes.join(" · "));
      return done(next);
    }

    case "photo.add": {
      if (await store.get("attachment", cmd.photoId)) return done(await store.get("attachment", cmd.photoId));
      const p = insert("attachment", { id: cmd.photoId, orgId: store.orgId, mime: cmd.mime, size: cmd.size, createdBy: actor.id, createdAt: at, updatedAt: at, version: 0 });
      return done(p);
    }

    case "issue.create": {
      const external = actor.id === EXTERNAL_MEMBER_ID;
      if (!external && !allowed("issue.create")) return fail("forbidden");
      const parsed = IssueDraft.safeParse(cmd.draft);
      if (!parsed.success) return fail("validation", parsed.error.issues[0]?.message);
      const d = parsed.data;
      if (!(await location(d.locationId))) return fail("notFound", "Ort unbekannt");
      if (d.assetId && !(await store.get("asset", d.assetId))) return fail("notFound", "Objekt unbekannt");
      if (!(await photosExist(cmd.photoIds))) return fail("notFound", "Foto fehlt");
      const issue: Issue = {
        ...base(), ...d, reporterId: actor.id, status: "new", photoIds: cmd.photoIds, relatedOrderId: null,
        reporterContact: cmd.reporterContact?.trim() || null, statusToken: cmd.statusToken ?? null,
      };
      let order: WorkOrder | null = null;
      if (d.hazard) {
        // Gefahr: sofort ein kritischer, unzugewiesener Auftrag. Zugestellt gilt er erst nach Serverbestätigung.
        order = insert("order", newOrder({ title: `Gefahr: ${clip(d.description, 60)}`, locationId: d.locationId, assetId: d.assetId, priority: "critical", sourceIssueId: issue.id, ownerId: null, dueAt: null }));
        issue.status = "linked";
        issue.relatedOrderId = order.id;
        orderEvent(order, "created", null, external ? "Aus Gefahrenmeldung von aussen" : "Aus Gefahrenmeldung");
      }
      if (d.assetId) assetEvent(d.assetId, "issueReported", `Meldung: ${clip(d.description, 80)}`, order?.id ?? null);
      insert("issue", issue);
      return done({ issue, order });
    }

    case "issue.dismiss": {
      if (!allowed("issue.triage")) return fail("forbidden");
      const issue = await store.get("issue", cmd.issueId);
      if (!issue) return fail("notFound");
      if (issue.status !== "new" && issue.status !== "triaged") return fail("conflict", "Meldung wurde bereits bearbeitet");
      return done(update("issue", issue, { status: "dismissed", dismissReason: cmd.reason.trim() }));
    }

    case "issue.convert": {
      if (!allowed("issue.triage")) return fail("forbidden");
      const issue = await store.get("issue", cmd.issueId);
      if (!issue) return fail("notFound");
      if (issue.status !== "new" && issue.status !== "triaged") return fail("conflict", "Meldung wurde bereits bearbeitet");
      if (!(await activeOwner(cmd.draft.ownerId))) return fail("ownerInactive");
      const order = insert("order", newOrder({ title: cmd.draft.title.trim(), locationId: issue.locationId, assetId: issue.assetId, priority: cmd.draft.priority, sourceIssueId: issue.id, ownerId: cmd.draft.ownerId, dueAt: cmd.draft.dueAt, repeat: cmd.draft.repeat ?? null }));
      update("issue", issue, { status: "linked", relatedOrderId: order.id });
      orderEvent(order, "created", null, "Aus Meldung");
      return done(order);
    }

    case "order.create": {
      if (!allowed("issue.triage")) return fail("forbidden");
      const d: NewOrderDraft = cmd.draft;
      if (!(await location(d.locationId))) return fail("notFound", "Diesen Ort gibt es nicht mehr");
      if (d.assetId && !(await store.get("asset", d.assetId))) return fail("notFound", "Objekt unbekannt");
      if (!(await activeOwner(d.ownerId))) return fail("ownerInactive");
      const order = insert("order", newOrder({ title: d.title.trim(), locationId: d.locationId, assetId: d.assetId, priority: d.priority, sourceIssueId: null, ownerId: d.ownerId, dueAt: d.dueAt, repeat: d.repeat ?? null }));
      orderEvent(order, "created", null, null);
      return done(order);
    }

    case "order.repeat": {
      if (!allowed("issue.triage")) return fail("forbidden");
      const order = await store.get("order", cmd.orderId);
      if (!order) return fail("notFound");
      if (order.version !== cmd.expectedVersion) return fail("conflict", "Der Auftrag wurde inzwischen geändert.");
      if (order.status === "completed" || order.status === "cancelled") return fail("invalidTransition");
      return done(update("order", order, { repeat: cmd.repeat }));
    }

    case "order.transition": {
      const current = await store.get("order", cmd.orderId);
      if (!current) return fail("notFound");
      // Nie blind überschreiben: wer auf einem alten Stand arbeitet, bekommt einen Konflikt.
      if (current.version !== cmd.expectedVersion) return fail("conflict", "Der Auftrag wurde inzwischen geändert.");
      const action: OrderAction = cmd.action.type === "submit" ? { ...cmd.action, evidencePhotoIds: cmd.photoIds } : cmd.action;
      if (action.type === "assign" && !(await activeOwner(action.ownerId))) return fail("ownerInactive");
      if (action.type === "block" && action.contactId && !(await store.get("contact", action.contactId))) return fail("notFound", "Firma unbekannt");
      if (!(await photosExist(cmd.photoIds))) return fail("notFound", "Foto fehlt");
      const res = transitionOrder(current, action, actor);
      if (!res.ok) return fail(res.error);
      const next = update("order", current, res.order);
      orderEvent(next, cmd.action.type, res.from, res.note);
      let follow: WorkOrder | null = null;
      if (next.status === "completed") {
        if (next.assetId) assetEvent(next.assetId, "orderCompleted", `Auftrag erledigt: ${next.title}`, next.id);
        if (next.sourceIssueId) {
          const issue = await store.get("issue", next.sourceIssueId);
          if (issue && issue.status !== "resolved") update("issue", issue, { status: "resolved" });
        }
        // Wiederholen: genau ein Nachfolger, auch wenn der Auftrag wieder eröffnet und erneut abgeschlossen wird.
        if (next.repeat && (await store.find("order", "repeatOf", next.id)).length === 0) {
          const org = await store.get("org", store.orgId);
          follow = insert("order", newOrder({
            title: next.title, locationId: next.locationId, assetId: next.assetId, priority: next.priority === "critical" ? "high" : next.priority, sourceIssueId: null,
            ownerId: next.ownerId && (await activeOwner(next.ownerId)) ? next.ownerId : null, dueAt: nextRepeatDue(next.repeat, next.dueAt, new Date(at), org?.dayEnd),
            repeat: next.repeat, repeatOf: next.id,
          }));
          orderEvent(follow, "created", null, "Wiederkehrend");
        }
      }
      return done({ order: next, follow });
    }

    case "control.planCreate": {
      if (!allowed("control.plan")) return fail("forbidden");
      const parsed = ControlPlanDraft.safeParse(cmd.draft);
      if (!parsed.success) return fail("validation", parsed.error.issues[0]?.message);
      const d = parsed.data;
      const problem = await planProblem(d);
      if (problem) return problem;
      const plan = insert("controlPlan", {
        ...base(), ...planFields(d), active: true, lastRunAt: null,
        nextDueAt: d.schedule ? toSeason(d.schedule, new Date(d.firstDueAt)).toISOString() : d.firstDueAt, pausedUntil: null,
      });
      return done(plan);
    }

    case "control.planUpdate": {
      if (!allowed("control.plan")) return fail("forbidden");
      const plan = await store.get("controlPlan", cmd.planId);
      if (!plan) return fail("notFound");
      if (plan.version !== cmd.expectedVersion) return fail("conflict", "Diese wiederkehrende Arbeit wurde inzwischen geändert.");
      const parsed = ControlPlanDraft.safeParse(cmd.draft);
      if (!parsed.success) return fail("validation", parsed.error.issues[0]?.message);
      const d = parsed.data;
      const problem = await planProblem(d);
      if (problem) return problem;
      return done(update("controlPlan", plan, {
        ...planFields(d), nextDueAt: d.schedule ? toSeason(d.schedule, new Date(d.firstDueAt)).toISOString() : d.firstDueAt,
        ...(cmd.active !== undefined ? { active: cmd.active } : {}),
      }));
    }

    case "control.planPause": {
      if (!allowed("control.plan")) return fail("forbidden");
      const plan = await store.get("controlPlan", cmd.planId);
      if (!plan) return fail("notFound");
      if (plan.version !== cmd.expectedVersion) return fail("conflict", "Diese wiederkehrende Arbeit wurde inzwischen geändert.");
      if (!cmd.until) return done(update("controlPlan", plan, { pausedUntil: null }));
      // Aussetzen bis: der nächste Termin liegt am oder nach dem Ende der Pause, im gewohnten Rhythmus.
      const until = new Date(cmd.until);
      let next = plan.nextDueAt;
      if (new Date(next) < until) {
        next = plan.schedule ? nextOccurrence(plan.schedule, plan.nextDueAt, new Date(until.getTime() - 1)) : (() => {
          const x = new Date(plan.nextDueAt); while (x < until) x.setDate(x.getDate() + plan.intervalDays); return x.toISOString();
        })();
      }
      return done(update("controlPlan", plan, { pausedUntil: cmd.until, nextDueAt: next }));
    }

    case "control.complete": {
      if (!allowed("control.run") && !allowed("control.clean")) return fail("forbidden");
      const plan = await store.get("controlPlan", cmd.planId);
      if (!plan || !plan.active) return fail("notFound");
      // Die Reinigung bestätigt nur Reinigungsarbeit (ADR 0038)
      if (!allowed("control.run") && plan.kind !== "cleaning") return fail("forbidden");
      if (plan.version !== cmd.expectedVersion) return fail("conflict", "Diese Kontrolle wurde inzwischen auf einem anderen Gerät abgeschlossen.");
      const check = checkResults(plan, cmd.results);
      if (!check.ok) return fail("validation", check.error === "defectNote" ? "Beschreibe jeden Mangel kurz." : check.error === "valueMissing" ? "Trag bei jedem Zählerstand eine Zahl ein." : "Unbekannter Prüfpunkt.");
      if (!(await photosExist(cmd.results.flatMap((r) => r.photoIds)))) return fail("notFound", "Foto fehlt");
      const dayEnd = (await store.get("org", store.orgId))?.dayEnd;
      const finished = new Date(at);
      const orders: WorkOrder[] = [];
      for (const r of cmd.results) {
        if (r.result !== "defect") continue;
        const item = plan.items.find((i) => i.id === r.itemId)!;
        const order = insert("order", newOrder({
          title: clip(r.note!.trim(), 70), locationId: plan.locationId, assetId: null,
          priority: item.critical ? "critical" : "high", sourceIssueId: null, ownerId: null, dueAt: item.critical ? null : dueAtFor("tomorrow", finished, dayEnd),
        }));
        orders.push(order);
        orderEvent(order, "created", null, `Aus Kontrolle «${plan.name}»: ${item.text}`);
      }
      // Nicht beantwortete Punkte werden als «offen» festgehalten, nicht weggelassen: der Nachweis zeigt die Lücke.
      const results = plan.items.map((it) => {
        const r = cmd.results.find((x) => x.itemId === it.id);
        return r ? { itemId: r.itemId, result: r.result, note: r.note?.trim() || null, photoIds: r.photoIds, value: r.value ?? null }
          : { itemId: it.id, result: "open" as const, note: null, photoIds: [], value: null };
      });
      const run = insert("controlRun", {
        ...base(), planId: plan.id, locationId: plan.locationId, actorId: actor.id, finishedAt: at, results,
        defectOrderIds: orders.map((o) => o.id), note: cmd.note?.trim() || null, minutes: cmd.minutes ?? null,
      });
      update("controlPlan", plan, { lastRunAt: at, nextDueAt: plan.schedule ? nextOccurrence(plan.schedule, plan.nextDueAt, finished) : nextDue(finished, plan.intervalDays) });
      return done({ run, orders });
    }

    case "contact.create": {
      if (!allowed("contact.edit")) return fail("forbidden");
      const parsed = ContactDraft.safeParse(cmd.draft);
      if (!parsed.success) return fail("validation", parsed.error.issues[0]?.message);
      for (const l of parsed.data.locationIds) if (!(await location(l))) return fail("notFound", "Ort unbekannt");
      const d = parsed.data;
      return done(insert("contact", { ...base(), name: d.name, trade: d.trade || null, ...(d.person ? { person: d.person } : {}), phone: d.phone || null, email: d.email || null, note: d.note || null, locationIds: d.locationIds, archivedAt: null }));
    }

    case "contact.update": {
      if (!allowed("contact.edit")) return fail("forbidden");
      const c = await store.get("contact", cmd.contactId);
      if (!c) return fail("notFound");
      if (c.version !== cmd.expectedVersion) return fail("conflict", "Der Kontakt wurde inzwischen geändert.");
      const parsed = ContactDraft.safeParse(cmd.draft);
      if (!parsed.success) return fail("validation", parsed.error.issues[0]?.message);
      const d = parsed.data;
      // Kontaktperson nur schreiben, wenn sie gesetzt ist oder war: so läuft der Server auch vor der Migration weiter.
      return done(update("contact", c, { name: d.name, trade: d.trade || null, ...(d.person || c.person ? { person: d.person || null } : {}), phone: d.phone || null, email: d.email || null, note: d.note || null, locationIds: d.locationIds, archivedAt: cmd.archived ? c.archivedAt ?? at : null }));
    }

    case "stock.create": {
      if (!allowed("stock.edit")) return fail("forbidden");
      const parsed = StockItemDraft.safeParse(cmd.draft);
      if (!parsed.success) return fail("validation", parsed.error.issues[0]?.message);
      if (!(await location(parsed.data.locationId))) return fail("notFound", "Lagerort unbekannt");
      const item = insert("stockItem", { ...base(), ...parsed.data, archivedAt: null });
      if (item.quantity > 0) insert("stockMovement", { ...base(), itemId: item.id, reason: "count", delta: item.quantity, quantityAfter: item.quantity, orderId: null, actorId: actor.id });
      return done(item);
    }

    case "stock.edit": {
      if (!allowed("stock.edit")) return fail("forbidden");
      const item = await store.get("stockItem", cmd.itemId);
      if (!item) return fail("notFound");
      if (item.version !== cmd.expectedVersion) return fail("conflict", "Der Artikel wurde inzwischen geändert.");
      const parsed = StockItemDraft.omit({ quantity: true }).safeParse(cmd.draft);
      if (!parsed.success) return fail("validation", parsed.error.issues[0]?.message);
      if (!(await location(parsed.data.locationId))) return fail("notFound", "Lagerort unbekannt");
      return done(update("stockItem", item, { ...parsed.data, archivedAt: cmd.archived ? item.archivedAt ?? at : null }));
    }

    case "stock.move": {
      if (!allowed("stock.move")) return fail("forbidden");
      const item = await store.get("stockItem", cmd.itemId);
      if (!item || item.archivedAt) return fail("notFound");
      if (cmd.orderId && !(await store.get("order", cmd.orderId))) return fail("notFound", "Auftrag unbekannt");
      // Differenz statt Stand: zwei Geräte, die offline je etwas entnehmen, ergeben zusammen den richtigen Bestand.
      // Ein negativer Bestand wird nicht verhindert (das Material ist weg), sondern als «Bestand zählen» angezeigt.
      const delta = cmd.reason === "take" ? -cmd.amount : cmd.amount;
      const next = update("stockItem", item, { quantity: item.quantity + delta });
      insert("stockMovement", { ...base(), itemId: item.id, reason: cmd.reason, delta, quantityAfter: next.quantity, orderId: cmd.orderId, actorId: actor.id });
      return done(next);
    }

    case "stock.count": {
      if (!allowed("stock.edit")) return fail("forbidden");
      const item = await store.get("stockItem", cmd.itemId);
      if (!item) return fail("notFound");
      if (item.version !== cmd.expectedVersion) return fail("conflict", "Inzwischen wurde etwas entnommen oder gezählt. Bitte neu zählen.");
      const next = update("stockItem", item, { quantity: cmd.quantity });
      insert("stockMovement", { ...base(), itemId: item.id, reason: "count", delta: cmd.quantity - item.quantity, quantityAfter: cmd.quantity, orderId: null, actorId: actor.id });
      return done(next);
    }

    case "absence.create": {
      if (!allowed("absence.manage")) return fail("forbidden");
      const parsed = AbsenceDraft.safeParse(cmd.draft);
      if (!parsed.success) return fail("validation", parsed.error.issues[0]?.message);
      const d = parsed.data;
      const who = await store.get("member", d.memberId);
      const deputy = await store.get("member", d.deputyId);
      if (!who || !deputy) return fail("notFound", "Person unbekannt");
      if (!deputy.active || deputy.id === EXTERNAL_MEMBER_ID) return fail("ownerInactive");
      // Übergabe: offene Aufträge gehen an die Vertretung. Der Verlauf hält fest, von wem.
      const open = (await store.find("order", "ownerId", who.id)).filter((o) => ["assigned", "inProgress", "blocked"].includes(o.status));
      for (const o of open) {
        const next = update("order", o, { ownerId: deputy.id });
        orderEvent(next, "handover", o.status, `Vertretung für ${who.displayName}`);
      }
      const absence = insert("absence", { ...base(), memberId: who.id, deputyId: deputy.id, startsAt: d.startsAt, endsAt: d.endsAt, note: d.note || null, orderIds: open.map((o) => o.id), endedAt: null });
      return done(absence);
    }

    case "absence.end": {
      if (!allowed("absence.manage")) return fail("forbidden");
      const a = await store.get("absence", cmd.absenceId);
      if (!a) return fail("notFound");
      if (a.version !== cmd.expectedVersion) return fail("conflict");
      if (a.endedAt) return done(a);
      return done(update("absence", a, { endedAt: at }));
    }

    case "event.create":
    case "event.update": {
      if (!allowed("event.manage")) return fail("forbidden");
      const parsed = AreaEventDraft.safeParse(cmd.draft);
      if (!parsed.success) return fail("validation", parsed.error.issues[0]?.message);
      const d = parsed.data;
      const loc = await store.get("location", d.locationId);
      if (!loc || loc.archivedAt) return fail("notFound", "Ort unbekannt");
      const fields = { title: d.title, kind: d.kind, locationId: d.locationId, startsAt: d.startsAt, endsAt: d.endsAt, organizer: d.organizer || null, note: d.note || null };
      if (cmd.type === "event.create") return done(insert("event", { ...base(), ...fields, cancelledAt: null }));
      const ev = await store.get("event", cmd.eventId);
      if (!ev || ev.cancelledAt) return fail("notFound");
      if (ev.version !== cmd.expectedVersion) return fail("conflict", "Dieser Anlass wurde inzwischen geändert.");
      return done(update("event", ev, fields));
    }

    case "event.delete": {
      if (!allowed("event.manage")) return fail("forbidden");
      const ev = await store.get("event", cmd.eventId);
      if (!ev) return fail("notFound");
      if (ev.cancelledAt) return done(ev);
      if (ev.version !== cmd.expectedVersion) return fail("conflict", "Dieser Anlass wurde inzwischen geändert.");
      return done(update("event", ev, { cancelledAt: at }));
    }
  }
}

/** Für Prüfungen und Anzeige: welche Einträge ein Befehl anlegt (Kennungen). */
export const insertedIds = (writes: Write[]) => writes.filter((w) => w.prev === null).map((w) => `${w.kind}:${w.entity.id}`);
export const touchedIds = (writes: Write[]) => writes.map((w) => `${w.kind}:${w.entity.id}`);
export type { ControlPlan, ControlRun };
