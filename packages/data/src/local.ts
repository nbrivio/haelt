import { openDB, type IDBPDatabase } from "idb";
import {
  AssetDraft, AssetLife, cleanAliases, dueAtFor, ControlPlanDraft, IssueDraft, can, checkResults, conditionLabel, nextDue, transitionOrder, type Condition, type ControlPlan, type ControlRun, validateSiteDraft, type SiteDraft,
  type Asset, type AssetEvent, type Issue, type Location, type Member, type OrderAction, type OrderEvent,
  type Organization, type WorkOrder,
} from "@a-real/domain";
import { DEMO_ORG_ID, demoAliases, demoControlPlans, demoAssetEvents, demoAssets, demoIssues, demoLocations, demoMembers, demoOrders, demoOrg } from "./seed";
import type { NewOrderDraft, OrderDraft, Repository, Result, ResultInput, StoredPhoto, SyncOperation } from "./types";

const DB_VERSION = 3;
const STORES = ["org", "members", "locations", "assets", "assetEvents", "issues", "orders", "orderEvents", "photos", "outbox", "meta", "controlPlans", "controlRuns"] as const;
type Store = (typeof STORES)[number];

const err = <T>(error: Exclude<Result<T>, { ok: true }>["error"], message?: string): Result<T> => ({ ok: false, error, message });
const ok = <T>(value: T): Result<T> => ({ ok: true, value });
const uuid = () => crypto.randomUUID();

/** Nicht erratbares Token für QR-Etiketten: 24 Zeichen, ca. 120 Bit. */
export function newQrToken(): string {
  const abc = "abcdefghjkmnpqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return Array.from(bytes, (b) => abc[b % abc.length]).join("");
}

/**
 * Lokales Repository auf IndexedDB. Eine Datenbank pro Mandant und Benutzer,
 * jede Änderung landet zusätzlich im Postausgang (für die spätere Synchronisation).
 */
export class LocalRepository implements Repository {
  private dbp: Promise<IDBPDatabase>;
  constructor(readonly orgId: string = DEMO_ORG_ID, userKey = "shared", private now: () => Date = () => new Date()) {
    this.dbp = openDB(`a-real:${orgId}:${userKey}`, DB_VERSION, {
      async upgrade(db, oldVersion, _newVersion, tx) {
        if (oldVersion < 1) {
          for (const s of STORES) {
            if (s === "outbox") db.createObjectStore(s, { keyPath: "clientOperationId" });
            else if (s === "meta") db.createObjectStore(s);
            else db.createObjectStore(s, { keyPath: "id" });
          }
        }
        if (oldVersion >= 1 && oldVersion < 3) {
          // v3: Kontrollen (Pläne und Durchgänge)
          for (const s of ["controlPlans", "controlRuns"] as const) if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, { keyPath: "id" });
        }
        if (oldVersion >= 1 && oldVersion < 2) {
          // v2: Standorte kennen EGID, Koordinate, Adressen und Herkunft.
          let cur = await tx.objectStore("locations").openCursor();
          while (cur) {
            await cur.update({ egid: null, point: null, addresses: [], geoSource: null, geoRetrievedAt: null, ...cur.value });
            cur = await cur.continue();
          }
        }
      },
    }).then(async (db) => {
      if (orgId === DEMO_ORG_ID && !(await db.get("meta", "seeded"))) await seed(db, now());
      // Bestehende Demo-Geräte erhalten die Demo-Kontrollen einmalig nach dem Update.
      if (orgId === DEMO_ORG_ID && !(await db.get("meta", "controlsSeeded"))) {
        const tx = db.transaction(["controlPlans", "meta"], "readwrite");
        for (const p of demoControlPlans(now())) await tx.objectStore("controlPlans").put(p);
        await tx.objectStore("meta").put(true, "controlsSeeded");
        await tx.done;
      }
      // Version 0.9: Rufnamen und eine zweite Person für geteilte Geräte, einmalig und ohne eigene Änderungen zu überschreiben.
      if (orgId === DEMO_ORG_ID && !(await db.get("meta", "v09Seeded"))) {
        const tx = db.transaction(["locations", "members", "meta"], "readwrite");
        for (const [id, aliases] of Object.entries(demoAliases)) {
          const l = (await tx.objectStore("locations").get(id)) as Location | undefined;
          if (l && l.aliases === undefined) await tx.objectStore("locations").put({ ...l, aliases });
        }
        for (const m of demoMembers) if (!(await tx.objectStore("members").get(m.id))) await tx.objectStore("members").put(m);
        await tx.objectStore("meta").put(true, "v09Seeded");
        await tx.done;
      }
      return db;
    });
  }

  private base() {
    const t = this.now().toISOString();
    return { id: uuid(), orgId: this.orgId, createdAt: t, updatedAt: t, version: 0 };
  }
  private op(entity: SyncOperation["entity"], entityId: string, kind: string, expectedVersion: number | null, payload: unknown): SyncOperation {
    return { clientOperationId: uuid(), orgId: this.orgId, entity, entityId, kind, expectedVersion, payload, status: "pending", createdAt: this.now().toISOString() };
  }
  private async all<T>(store: Store): Promise<T[]> {
    return (await (await this.dbp).getAll(store)) as T[];
  }
  private mine(actor: Member) {
    return actor.orgId === this.orgId && actor.active;
  }

  async org() { return (await (await this.dbp).get("org", this.orgId)) as Organization; }
  members() { return this.all<Member>("members"); }
  locations() { return this.all<Location>("locations"); }
  async assets() { return (await this.all<Asset>("assets")).sort((a, b) => a.name.localeCompare(b.name, "de")); }
  async asset(id: string) { return (await (await this.dbp).get("assets", id)) as Asset | undefined; }
  async assetByToken(token: string) {
    const t = token.trim();
    return (await this.all<Asset>("assets")).find((a) => a.qrToken === t || a.assetTag.toLowerCase() === t.toLowerCase());
  }
  async findDuplicateSerial(serial: string) {
    const s = serial.trim().toLowerCase();
    if (!s) return undefined;
    return (await this.all<Asset>("assets")).find((a) => a.serialNumber?.toLowerCase() === s);
  }
  async assetEvents(assetId: string) {
    return (await this.all<AssetEvent>("assetEvents")).filter((e) => e.assetId === assetId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  async issues() { return (await this.all<Issue>("issues")).sort((a, b) => b.createdAt.localeCompare(a.createdAt)); }
  async orders() { return this.all<WorkOrder>("orders"); }
  async order(id: string) { return (await (await this.dbp).get("orders", id)) as WorkOrder | undefined; }
  async orderEvents(orderId: string) {
    return (await this.all<OrderEvent>("orderEvents")).filter((e) => e.orderId === orderId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  async photo(id: string) { return ((await (await this.dbp).get("photos", id)) as StoredPhoto | undefined)?.blob; }
  async outbox() { return (await this.all<SyncOperation>("outbox")).sort((a, b) => a.createdAt.localeCompare(b.createdAt)); }

  async createSite(input: SiteDraft, actor: Member): Promise<Result<{ site: Location; children: Location[] }>> {
    if (!this.mine(actor) || !can(actor.role, "site.configure")) return err("forbidden");
    const db = await this.dbp;
    const tx = db.transaction(["locations", "outbox"], "readwrite");
    const existing = (await tx.objectStore("locations").getAll()) as Location[];
    const check = validateSiteDraft(input, existing);
    if (!check.ok) return { ok: false, error: "validation", message: check.problems[0]?.message, problems: check.problems };
    const d = check.value;
    const at = this.now().toISOString();
    const site: Location = {
      ...this.base(), parentId: null, type: "site", name: d.name, code: d.code, archivedAt: null,
      egid: null, point: d.point, addresses: d.address ? [d.address] : [], geoSource: d.point ? "gwr" : null, geoRetrievedAt: d.point ? at : null,
    };
    const children: Location[] = [
      ...d.buildings.map((b): Location => ({
        ...this.base(), parentId: site.id, type: "building", name: b.name, code: b.code, archivedAt: null,
        egid: b.egid, point: b.point, addresses: b.addresses, geoSource: b.geoSource, geoRetrievedAt: b.geoSource === "gwr" ? at : null,
      })),
      ...d.zones.map((z): Location => ({
        ...this.base(), parentId: site.id, type: "zone", name: z.name, code: z.code, archivedAt: null,
        egid: null, point: null, addresses: [], geoSource: null, geoRetrievedAt: null,
      })),
    ];
    for (const l of [site, ...children]) {
      await tx.objectStore("locations").put(l);
      await tx.objectStore("outbox").put(this.op("location", l.id, "create", null, l));
    }
    await tx.done;
    return ok({ site, children });
  }

  async setLocationAliases(locationId: string, expectedVersion: number, aliases: string[], actor: Member): Promise<Result<Location>> {
    if (!this.mine(actor) || !can(actor.role, "location.name")) return err("forbidden");
    const db = await this.dbp;
    const tx = db.transaction(["locations", "outbox"], "readwrite");
    const loc = (await tx.objectStore("locations").get(locationId)) as Location | undefined;
    if (!loc) return err("notFound");
    if (loc.version !== expectedVersion) return err("conflict", "Der Ort wurde inzwischen geändert. Bitte neu laden.");
    const clean = cleanAliases(aliases, loc);
    if (!clean.ok) return err("validation", clean.message);
    const next: Location = { ...loc, aliases: clean.value, version: loc.version + 1, updatedAt: this.now().toISOString() };
    await tx.objectStore("locations").put(next);
    await tx.objectStore("outbox").put(this.op("location", loc.id, "aliases", loc.version, { aliases: clean.value }));
    await tx.done;
    return ok(next);
  }

  async updateOrg(patch: { dayEnd?: string }, actor: Member): Promise<Result<Organization>> {
    if (!this.mine(actor) || !can(actor.role, "site.configure")) return err("forbidden");
    if (patch.dayEnd !== undefined && !/^([01]\d|2[0-3]):[0-5]\d$/.test(patch.dayEnd)) return err("validation", "Uhrzeit im Format HH:MM.");
    const db = await this.dbp;
    const tx = db.transaction(["org", "outbox"], "readwrite");
    const org = (await tx.objectStore("org").get(this.orgId)) as Organization;
    const next: Organization = { ...org, ...patch, version: org.version + 1, updatedAt: this.now().toISOString() };
    await tx.objectStore("org").put(next);
    await tx.objectStore("outbox").put(this.op("organization", org.id, "settings", org.version, patch));
    await tx.done;
    return ok(next);
  }

  async createAsset(input: AssetDraft, actor: Member): Promise<Result<Asset>> {
    if (!this.mine(actor) || !can(actor.role, "asset.create")) return err("forbidden");
    const parsed = AssetDraft.safeParse(input);
    if (!parsed.success) return err("validation", parsed.error.issues[0]?.message);
    const d = parsed.data;
    const db = await this.dbp;
    const tx = db.transaction(["assets", "assetEvents", "locations", "outbox", "meta"], "readwrite");
    if (!(await tx.objectStore("locations").get(d.locationId))) return err("notFound", "Diesen Ort gibt es nicht mehr");
    const n = (((await tx.objectStore("meta").get("assetCounter")) as number | undefined) ?? 0) + 1;
    await tx.objectStore("meta").put(n, "assetCounter");
    const b = this.base();
    const asset: Asset = {
      ...b, ...d, serialNumber: d.serialNumber || null, manufacturer: d.manufacturer || null, notes: d.notes || null,
      acquiredYear: d.acquiredYear ?? null, lifespanYears: d.lifespanYears ?? null,
      assetTag: `INV-${String(n).padStart(4, "0")}`, qrToken: newQrToken(),
      assessedAt: d.condition === "unknown" ? null : b.createdAt, lifecycle: "active",
    };
    const ev: AssetEvent = { ...this.base(), assetId: asset.id, type: "created", summary: "Objekt erfasst", actorId: actor.id, relatedOrderId: null };
    await tx.objectStore("assets").put(asset);
    await tx.objectStore("assetEvents").put(ev);
    await tx.objectStore("outbox").put(this.op("asset", asset.id, "create", null, asset));
    await tx.done;
    return ok(asset);
  }

  private async storePhotos(tx: { objectStore(n: "photos" | "outbox"): { put(v: unknown): Promise<unknown> } }, blobs: Blob[]) {
    const ids: string[] = [];
    for (const blob of blobs) {
      const p: StoredPhoto = { id: uuid(), orgId: this.orgId, blob, mime: blob.type || "image/jpeg", size: blob.size, createdAt: this.now().toISOString() };
      await tx.objectStore("photos").put(p);
      await tx.objectStore("outbox").put(this.op("attachment", p.id, "upload", null, { mime: p.mime, size: p.size }));
      ids.push(p.id);
    }
    return ids;
  }

  private newOrder(patch: Pick<WorkOrder, "title" | "locationId" | "assetId" | "priority" | "sourceIssueId" | "ownerId" | "dueAt">): WorkOrder {
    return {
      ...this.base(), ...patch, status: patch.ownerId ? "assigned" : "open", blockedReason: null,
      completionSummary: null, evidencePhotoIds: [], reviewedById: null, cancelReason: null,
    };
  }
  private orderEvent(o: WorkOrder, action: string, from: WorkOrder["status"] | null, actor: Member, note: string | null): OrderEvent {
    return { ...this.base(), orderId: o.id, action, fromStatus: from, toStatus: o.status, actorId: actor.id, note };
  }

  async createIssue(input: IssueDraft, photos: Blob[], actor: Member): Promise<Result<{ issue: Issue; order: WorkOrder | null }>> {
    if (!this.mine(actor) || !can(actor.role, "issue.create")) return err("forbidden");
    const parsed = IssueDraft.safeParse(input);
    if (!parsed.success) return err("validation", parsed.error.issues[0]?.message);
    const d = parsed.data;
    const db = await this.dbp;
    const tx = db.transaction(["issues", "orders", "orderEvents", "assetEvents", "locations", "assets", "photos", "outbox"], "readwrite");
    if (!(await tx.objectStore("locations").get(d.locationId))) return err("notFound", "Ort unbekannt");
    if (d.assetId && !(await tx.objectStore("assets").get(d.assetId))) return err("notFound", "Objekt unbekannt");
    const photoIds = await this.storePhotos(tx, photos);
    const issue: Issue = { ...this.base(), ...d, reporterId: actor.id, status: "new", photoIds, relatedOrderId: null };
    let order: WorkOrder | null = null;
    if (d.hazard) {
      // Gefahr: sofort ein kritischer, unzugewiesener Auftrag. Zugestellt gilt er erst nach Serverbestätigung.
      order = this.newOrder({ title: `Gefahr: ${d.description.slice(0, 60)}`, locationId: d.locationId, assetId: d.assetId, priority: "critical", sourceIssueId: issue.id, ownerId: null, dueAt: null });
      issue.status = "linked";
      issue.relatedOrderId = order.id;
      await tx.objectStore("orders").put(order);
      await tx.objectStore("orderEvents").put(this.orderEvent(order, "created", null, actor, "Aus Gefahrenmeldung"));
      await tx.objectStore("outbox").put(this.op("workOrder", order.id, "create", null, order));
    }
    if (d.assetId) {
      const ev: AssetEvent = { ...this.base(), assetId: d.assetId, type: "issueReported", summary: `Meldung: ${d.description.slice(0, 80)}`, actorId: actor.id, relatedOrderId: order?.id ?? null };
      await tx.objectStore("assetEvents").put(ev);
    }
    await tx.objectStore("issues").put(issue);
    await tx.objectStore("outbox").put(this.op("issue", issue.id, "create", null, issue));
    await tx.done;
    return ok({ issue, order });
  }

  async assessAsset(assetId: string, expectedVersion: number, condition: Condition, note: string | null, actor: Member): Promise<Result<Asset>> {
    if (!this.mine(actor) || !can(actor.role, "asset.edit")) return err("forbidden");
    const db = await this.dbp;
    const tx = db.transaction(["assets", "assetEvents", "outbox"], "readwrite");
    const asset = (await tx.objectStore("assets").get(assetId)) as Asset | undefined;
    if (!asset) return err("notFound");
    if (asset.version !== expectedVersion) return err("conflict", "Das Objekt wurde inzwischen geändert. Bitte neu laden.");
    const t = this.now().toISOString();
    const next: Asset = { ...asset, condition, assessedAt: condition === "unknown" ? asset.assessedAt : t, version: asset.version + 1, updatedAt: t };
    const clean = note?.trim() || null;
    const summary = `Zustand: ${conditionLabel[condition]}${clean ? ` · ${clean}` : ""}`;
    const ev: AssetEvent = { ...this.base(), assetId, type: "conditionChanged", summary, actorId: actor.id, relatedOrderId: null };
    await tx.objectStore("assets").put(next);
    await tx.objectStore("assetEvents").put(ev);
    await tx.objectStore("outbox").put(this.op("asset", assetId, "assess", asset.version, { condition, note: clean }));
    await tx.done;
    return ok(next);
  }

  async setAssetLife(assetId: string, expectedVersion: number, life: AssetLife, actor: Member): Promise<Result<Asset>> {
    if (!this.mine(actor) || !can(actor.role, "asset.edit")) return err("forbidden");
    const parsed = AssetLife.safeParse(life);
    if (!parsed.success) return err("validation", parsed.error.issues[0]?.message);
    const { acquiredYear, lifespanYears } = parsed.data;
    if (acquiredYear !== null && acquiredYear > this.now().getFullYear() + 1) return err("validation", "Jahr liegt in der Zukunft");
    const db = await this.dbp;
    const tx = db.transaction(["assets", "assetEvents", "outbox"], "readwrite");
    const asset = (await tx.objectStore("assets").get(assetId)) as Asset | undefined;
    if (!asset) return err("notFound");
    if (asset.version !== expectedVersion) return err("conflict", "Das Objekt wurde inzwischen geändert. Bitte neu laden.");
    const next: Asset = { ...asset, acquiredYear, lifespanYears, version: asset.version + 1, updatedAt: this.now().toISOString() };
    const summary = [acquiredYear !== null ? `Anschaffung ${acquiredYear}` : null, lifespanYears !== null ? `Nutzungsdauer ${lifespanYears} Jahre` : null].filter(Boolean).join(" · ") || "Anschaffung und Nutzungsdauer entfernt";
    const ev: AssetEvent = { ...this.base(), assetId, type: "edited", summary, actorId: actor.id, relatedOrderId: null };
    await tx.objectStore("assets").put(next);
    await tx.objectStore("assetEvents").put(ev);
    await tx.objectStore("outbox").put(this.op("asset", assetId, "life", asset.version, { acquiredYear, lifespanYears }));
    await tx.done;
    return ok(next);
  }

  async dismissIssue(issueId: string, reason: string, actor: Member): Promise<Result<Issue>> {
    if (!this.mine(actor) || !can(actor.role, "issue.triage")) return err("forbidden");
    const why = reason.trim();
    if (!why) return err("reasonRequired", "Bitte kurz begründen, warum die Meldung geschlossen wird.");
    const db = await this.dbp;
    const tx = db.transaction(["issues", "outbox"], "readwrite");
    const issue = (await tx.objectStore("issues").get(issueId)) as Issue | undefined;
    if (!issue) return err("notFound");
    if (issue.status !== "new" && issue.status !== "triaged") return err("conflict", "Meldung wurde bereits bearbeitet");
    const next: Issue = { ...issue, status: "dismissed", dismissReason: why, version: issue.version + 1, updatedAt: this.now().toISOString() };
    await tx.objectStore("issues").put(next);
    await tx.objectStore("outbox").put(this.op("issue", issueId, "dismiss", issue.version, { reason: why }));
    await tx.done;
    return ok(next);
  }

  async convertIssue(issueId: string, draft: OrderDraft, actor: Member): Promise<Result<WorkOrder>> {
    if (!this.mine(actor) || !can(actor.role, "issue.triage")) return err("forbidden");
    if (!draft.title.trim()) return err("validation", "Titel fehlt");
    const db = await this.dbp;
    const tx = db.transaction(["issues", "orders", "orderEvents", "members", "outbox"], "readwrite");
    const issue = (await tx.objectStore("issues").get(issueId)) as Issue | undefined;
    if (!issue) return err("notFound");
    if (issue.status !== "new" && issue.status !== "triaged") return err("conflict", "Meldung wurde bereits bearbeitet");
    if (draft.ownerId) {
      const owner = (await tx.objectStore("members").get(draft.ownerId)) as Member | undefined;
      if (!owner?.active) return err("ownerInactive");
    }
    const order = this.newOrder({ title: draft.title.trim(), locationId: issue.locationId, assetId: issue.assetId, priority: draft.priority, sourceIssueId: issue.id, ownerId: draft.ownerId, dueAt: draft.dueAt });
    const next: Issue = { ...issue, status: "linked", relatedOrderId: order.id, version: issue.version + 1, updatedAt: this.now().toISOString() };
    await tx.objectStore("orders").put(order);
    await tx.objectStore("issues").put(next);
    await tx.objectStore("orderEvents").put(this.orderEvent(order, "created", null, actor, "Aus Meldung"));
    await tx.objectStore("outbox").put(this.op("workOrder", order.id, "create", null, order));
    await tx.objectStore("outbox").put(this.op("issue", issue.id, "link", issue.version, { relatedOrderId: order.id }));
    await tx.done;
    return ok(order);
  }

  async createOrder(draft: NewOrderDraft, actor: Member): Promise<Result<WorkOrder>> {
    if (!this.mine(actor) || !can(actor.role, "issue.triage")) return err("forbidden");
    const title = draft.title.trim();
    if (!title) return err("validation", "Der Titel fehlt");
    const db = await this.dbp;
    const tx = db.transaction(["orders", "orderEvents", "locations", "members", "outbox"], "readwrite");
    if (!(await tx.objectStore("locations").get(draft.locationId))) return err("notFound", "Diesen Ort gibt es nicht mehr");
    if (draft.ownerId) {
      const owner = (await tx.objectStore("members").get(draft.ownerId)) as Member | undefined;
      if (!owner?.active) return err("ownerInactive");
    }
    const order = this.newOrder({ title, locationId: draft.locationId, assetId: draft.assetId, priority: draft.priority, sourceIssueId: null, ownerId: draft.ownerId, dueAt: draft.dueAt });
    await tx.objectStore("orders").put(order);
    await tx.objectStore("orderEvents").put(this.orderEvent(order, "created", null, actor, null));
    await tx.objectStore("outbox").put(this.op("workOrder", order.id, "create", null, order));
    await tx.done;
    return ok(order);
  }

  async transition(orderId: string, expectedVersion: number, action: OrderAction, photos: Blob[], actor: Member): Promise<Result<WorkOrder>> {
    if (!this.mine(actor)) return err("forbidden");
    const db = await this.dbp;
    const tx = db.transaction(["orders", "orderEvents", "issues", "assetEvents", "members", "photos", "outbox"], "readwrite");
    const current = (await tx.objectStore("orders").get(orderId)) as WorkOrder | undefined;
    if (!current) return err("notFound");
    // Nie blind überschreiben: wer auf einem alten Stand arbeitet, bekommt einen Konflikt.
    if (current.version !== expectedVersion) return err("conflict", "Der Auftrag wurde inzwischen geändert.");
    if (action.type === "assign") {
      const owner = (await tx.objectStore("members").get(action.ownerId)) as Member | undefined;
      if (!owner?.active) return err("ownerInactive");
    }
    // Erst prüfen, dann Fotos speichern: abgelehnte Übergänge hinterlassen nichts.
    const probe = action.type === "submit" ? { ...action, evidencePhotoIds: photos.map((_, i) => `pending-${i}`) } : action;
    const check = transitionOrder(current, probe, actor);
    if (!check.ok) return err(check.error);
    const photoIds = await this.storePhotos(tx, action.type === "submit" ? photos : []);
    const res = transitionOrder(current, action.type === "submit" ? { ...action, evidencePhotoIds: photoIds } : action, actor);
    if (!res.ok) return err(res.error);
    const next: WorkOrder = { ...res.order, version: current.version + 1, updatedAt: this.now().toISOString() };
    await tx.objectStore("orders").put(next);
    await tx.objectStore("orderEvents").put(this.orderEvent(next, action.type, res.from, actor, res.note));
    await tx.objectStore("outbox").put(this.op("workOrder", next.id, `transition:${action.type}`, expectedVersion, action));
    if (next.status === "completed") {
      if (next.assetId) {
        const ev: AssetEvent = { ...this.base(), assetId: next.assetId, type: "orderCompleted", summary: `Auftrag erledigt: ${next.title}`, actorId: actor.id, relatedOrderId: next.id };
        await tx.objectStore("assetEvents").put(ev);
      }
      if (next.sourceIssueId) {
        const issue = (await tx.objectStore("issues").get(next.sourceIssueId)) as Issue | undefined;
        if (issue) await tx.objectStore("issues").put({ ...issue, status: "resolved", version: issue.version + 1, updatedAt: next.updatedAt });
      }
    }
    await tx.done;
    return ok(next);
  }

  async controlPlans() {
    return (await this.all<ControlPlan>("controlPlans")).filter((p) => p.active).sort((a, b) => a.nextDueAt.localeCompare(b.nextDueAt));
  }
  async controlPlan(id: string) { return (await (await this.dbp).get("controlPlans", id)) as ControlPlan | undefined; }
  async controlRuns(planId?: string) {
    return (await this.all<ControlRun>("controlRuns")).filter((r) => !planId || r.planId === planId).sort((a, b) => b.finishedAt.localeCompare(a.finishedAt));
  }

  async createControlPlan(input: ControlPlanDraft, actor: Member): Promise<Result<ControlPlan>> {
    if (!this.mine(actor) || !can(actor.role, "control.plan")) return err("forbidden");
    const parsed = ControlPlanDraft.safeParse(input);
    if (!parsed.success) return err("validation", parsed.error.issues[0]?.message);
    const d = parsed.data;
    const db = await this.dbp;
    const tx = db.transaction(["controlPlans", "locations", "outbox"], "readwrite");
    if (!(await tx.objectStore("locations").get(d.locationId))) return err("notFound", "Diesen Ort gibt es nicht mehr");
    const plan: ControlPlan = {
      ...this.base(), name: d.name.trim(), kind: d.kind, locationId: d.locationId, intervalDays: d.intervalDays,
      items: d.items.map((it) => ({ ...it, text: it.text.trim() })), active: true, lastRunAt: null, nextDueAt: d.firstDueAt,
    };
    await tx.objectStore("controlPlans").put(plan);
    await tx.objectStore("outbox").put(this.op("controlPlan", plan.id, "create", null, plan));
    await tx.done;
    return ok(plan);
  }

  async completeControl(planId: string, expectedVersion: number, results: ResultInput[], actor: Member): Promise<Result<{ run: ControlRun; orders: WorkOrder[] }>> {
    if (!this.mine(actor) || !can(actor.role, "control.run")) return err("forbidden");
    const dayEnd = (await this.org())?.dayEnd;
    const db = await this.dbp;
    const tx = db.transaction(["controlPlans", "controlRuns", "orders", "orderEvents", "photos", "outbox"], "readwrite");
    const plan = (await tx.objectStore("controlPlans").get(planId)) as ControlPlan | undefined;
    if (!plan || !plan.active) return err("notFound");
    if (plan.version !== expectedVersion) return err("conflict", "Diese Kontrolle wurde inzwischen auf einem anderen Gerät abgeschlossen.");
    const check = checkResults(plan, results);
    if (!check.ok) return err("validation", check.error === "defectNote" ? "Beschreibe jeden Mangel kurz." : "Beantworte jeden Prüfpunkt.");
    const finished = this.now();
    const stored = [] as ControlRun["results"];
    const orders: WorkOrder[] = [];
    for (const r of results) {
      const photoIds = await this.storePhotos(tx, r.photos);
      stored.push({ itemId: r.itemId, result: r.result, note: r.note?.trim() || null, photoIds });
      if (r.result !== "defect") continue;
      const item = plan.items.find((i) => i.id === r.itemId)!;
      const due = new Date(dueAtFor("tomorrow", finished, dayEnd)!);
      const order = this.newOrder({
        title: `${r.note!.trim().slice(0, 70)}`, locationId: plan.locationId, assetId: null,
        priority: item.critical ? "critical" : "high", sourceIssueId: null, ownerId: null, dueAt: item.critical ? null : due.toISOString(),
      });
      orders.push(order);
      await tx.objectStore("orders").put(order);
      await tx.objectStore("orderEvents").put(this.orderEvent(order, "created", null, actor, `Aus Kontrolle «${plan.name}»: ${item.text}`));
      await tx.objectStore("outbox").put(this.op("workOrder", order.id, "create", null, order));
    }
    const run: ControlRun = { ...this.base(), planId, locationId: plan.locationId, actorId: actor.id, finishedAt: finished.toISOString(), results: stored, defectOrderIds: orders.map((o) => o.id) };
    const next: ControlPlan = { ...plan, lastRunAt: run.finishedAt, nextDueAt: nextDue(finished, plan.intervalDays), version: plan.version + 1, updatedAt: run.finishedAt };
    await tx.objectStore("controlRuns").put(run);
    await tx.objectStore("controlPlans").put(next);
    await tx.objectStore("outbox").put(this.op("controlRun", run.id, "create", null, run));
    await tx.done;
    return ok({ run, orders });
  }

  async resetDemo() {
    if (this.orgId !== DEMO_ORG_ID) return;
    const db = await this.dbp;
    const tx = db.transaction([...STORES], "readwrite");
    for (const s of STORES) await tx.objectStore(s).clear();
    await tx.done;
    await seed(db, this.now());
  }
}

async function seed(db: IDBPDatabase, now: Date) {
  const tx = db.transaction([...STORES], "readwrite");
  await tx.objectStore("org").put(demoOrg);
  for (const m of demoMembers) await tx.objectStore("members").put(m);
  for (const l of demoLocations) await tx.objectStore("locations").put(l);
  for (const a of demoAssets) await tx.objectStore("assets").put(a);
  for (const e of demoAssetEvents) await tx.objectStore("assetEvents").put(e);
  for (const o of demoOrders) await tx.objectStore("orders").put(o);
  for (const i of demoIssues) await tx.objectStore("issues").put(i);
  await tx.objectStore("meta").put(demoAssets.length, "assetCounter");
  for (const p of demoControlPlans(now)) await tx.objectStore("controlPlans").put(p);
  await tx.objectStore("meta").put(true, "controlsSeeded");
  await tx.objectStore("meta").put(true, "seeded");
  await tx.done;
}
