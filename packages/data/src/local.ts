import { openDB, type IDBPDatabase, type IDBPTransaction } from "idb";
import {
  Command as CommandSchema, execute, fail, idsFor, insertedIds, toSeason, touchedIds,
  type Absence, type AbsenceDraft, type AreaEvent, type AreaEventDraft, type Asset, type AssetDraft, type AssetEvent, type AssetLife, type AssetPatch, type OrderPatch, type Attachment, type Command, type Condition, type Contact, type ContactDraft,
  type ControlPlan, type ControlPlanDraft, type ControlRun, type EntityKind, type EntityMap, type Issue, type IssueDraft, type Location, type LocationInput, type LocationPatch, type Member, type NewOrderDraft,
  type OrderAction, type OrderDraft, type OrderEvent, type Organization, type Repeat, type Result, type SiteDraft, type StockItem, type StockItemDraft, type StockMovement,
  type Store as EngineStore, type WorkOrder, type Write,
} from "@a-real/domain";
import { DEMO_ORG_ID, demoAliases, demoControlPlans, demoAssetEvents, demoAssets, demoIssues, demoLocations, demoMembers, demoOrders, demoOrg, demoExtras, demoV13, demoV14Locations, DEMO_SITE_ADDRESS, DEMO_SITE_POINT, demoHistory, demoEvents } from "./seed";
import { demoVerlauf } from "./seed-verlauf";
import type { Repository, ResultInput, StoredPhoto, SyncOperation } from "./types";

const DB_VERSION = 5; // v5: Anlässe (ADR 0033)
const STORES = ["org", "members", "locations", "assets", "assetEvents", "issues", "orders", "orderEvents", "photos", "outbox", "meta", "controlPlans", "controlRuns",
  "contacts", "stockItems", "stockMovements", "absences", "events"] as const;
type StoreName = (typeof STORES)[number];

/** Ablage pro Art von Eintrag. Fotos: Angaben und (sobald vorhanden) die Datei im selben Eintrag. */
export const STORE_OF: Record<EntityKind, StoreName> = {
  org: "org", member: "members", location: "locations", asset: "assets", assetEvent: "assetEvents", issue: "issues", order: "orders", orderEvent: "orderEvents",
  attachment: "photos", controlPlan: "controlPlans", controlRun: "controlRuns", contact: "contacts", stockItem: "stockItems", stockMovement: "stockMovements", absence: "absences", event: "events",
};

const uuid = () => crypto.randomUUID();
type Tx = IDBPTransaction<unknown, StoreName[], "readwrite">;

/** Nicht erratbares Token für QR-Etiketten: 24 Zeichen, ca. 120 Bit. */
export function newQrToken(length = 24): string {
  const abc = "abcdefghjkmnpqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (b) => abc[b % abc.length]).join("");
}

const asAttachment = (p: StoredPhoto): Attachment => ({ id: p.id, orgId: p.orgId, mime: p.mime, size: p.size, createdBy: p.createdBy ?? "", createdAt: p.createdAt, updatedAt: p.updatedAt ?? p.createdAt, version: p.version ?? 0 });

/**
 * Lokales Repository auf IndexedDB. Eine Datenbank pro Mandant und Benutzer.
 * Jede Änderung ist ein Befehl: ausgeführt mit derselben Logik wie auf dem Server (`execute`), dann im Postausgang.
 */
export class LocalRepository implements Repository {
  private dbp: Promise<IDBPDatabase>;
  /** Lädt fehlende Fotos nach (echtes Areal). */
  photoFetcher: ((id: string) => Promise<Blob | undefined>) | null = null;
  constructor(readonly orgId: string = DEMO_ORG_ID, userKey = "shared", private now: () => Date = () => new Date()) {
    this.dbp = openDB(`a-real:${orgId}:${userKey}`, DB_VERSION, {
      async upgrade(db, oldVersion, _newVersion, tx) {
        for (const s of STORES) {
          if (db.objectStoreNames.contains(s)) continue;
          if (s === "outbox") db.createObjectStore(s, { keyPath: "clientOperationId" });
          else if (s === "meta") db.createObjectStore(s);
          else db.createObjectStore(s, { keyPath: "id" });
        }
        if (oldVersion >= 1 && oldVersion < 2) {
          // v2: Standorte kennen EGID, Koordinate, Adressen und Herkunft.
          let cur = await tx.objectStore("locations").openCursor();
          while (cur) {
            await cur.update({ egid: null, point: null, addresses: [], geoSource: null, geoRetrievedAt: null, ...cur.value });
            cur = await cur.continue();
          }
        }
        if (oldVersion >= 1 && oldVersion < 4) {
          // v4: Postausgang als Befehle (ADR 0020). Alte Einträge lassen sich nicht senden; die Demo synchronisiert ohnehin nie.
          await tx.objectStore("outbox").clear();
        }
      },
    }).then(async (db) => {
      if (orgId !== DEMO_ORG_ID) return db;
      if (!(await db.get("meta", "seeded"))) await seed(db, now());
      // Bestehende Demo-Geräte erhalten Ergänzungen einmalig nach dem Update, ohne eigene Änderungen zu überschreiben.
      if (!(await db.get("meta", "controlsSeeded"))) {
        const tx = db.transaction(["controlPlans", "meta"], "readwrite");
        for (const p of demoControlPlans(now())) await tx.objectStore("controlPlans").put(p);
        await tx.objectStore("meta").put(true, "controlsSeeded");
        await tx.done;
      }
      if (!(await db.get("meta", "v09Seeded"))) {
        const tx = db.transaction(["locations", "members", "meta"], "readwrite");
        for (const [id, aliases] of Object.entries(demoAliases)) {
          const l = (await tx.objectStore("locations").get(id)) as Location | undefined;
          if (l && l.aliases === undefined) await tx.objectStore("locations").put({ ...l, aliases });
        }
        for (const m of demoMembers) if (!(await tx.objectStore("members").get(m.id))) await tx.objectStore("members").put(m);
        await tx.objectStore("meta").put(true, "v09Seeded");
        await tx.done;
      }
      if (!(await db.get("meta", "v11Seeded"))) await seedExtras(db, now());
      if (!(await db.get("meta", "v13Seeded"))) await seedV13(db, now());
      if (!(await db.get("meta", "v14Seeded"))) await seedV14(db, now());
      if (!(await db.get("meta", "v14History"))) await seedHistory(db, now());
      if (!(await db.get("meta", "v17Events"))) await seedEvents(db, now());
      if (!(await db.get("meta", "v119Verlauf"))) await seedVerlauf(db, now());
      return db;
    });
  }

  private async all<T>(store: StoreName): Promise<T[]> {
    return (await (await this.dbp).getAll(store)) as T[];
  }

  /** Lesender Zugriff für die Logik, innerhalb der laufenden Transaktion. */
  private storeFor(tx: Tx): EngineStore {
    const orgId = this.orgId;
    const get = async <K extends EntityKind>(kind: K, id: string): Promise<EntityMap[K] | undefined> => {
      const v = await tx.objectStore(STORE_OF[kind]).get(id);
      if (!v) return undefined;
      return (kind === "attachment" ? asAttachment(v as StoredPhoto) : v) as EntityMap[K];
    };
    return {
      orgId,
      get,
      async find(kind, field, value) {
        const rows = (await tx.objectStore(STORE_OF[kind]).getAll()) as Record<string, unknown>[];
        const list = kind === "attachment" ? rows.map((r) => asAttachment(r as unknown as StoredPhoto)) : rows;
        return (field === undefined ? list : list.filter((r) => (r as Record<string, unknown>)[field] === value)) as never;
      },
      async nextAssetNumber() {
        const counter = ((await tx.objectStore("meta").get("assetCounter")) as number | undefined) ?? 0;
        const tags = ((await tx.objectStore("assets").getAll()) as Asset[]).map((a) => Number(/^INV-(\d+)$/.exec(a.assetTag)?.[1] ?? 0));
        const n = Math.max(counter, ...tags, 0) + 1;
        await tx.objectStore("meta").put(n, "assetCounter");
        return n;
      },
    };
  }

  private async applyWrites(tx: Tx, writes: Write[]) {
    for (const w of writes) {
      const store = tx.objectStore(STORE_OF[w.kind]);
      if (w.kind === "attachment") {
        const existing = (await store.get(w.entity.id)) as StoredPhoto | undefined;
        await store.put({ ...existing, ...w.entity });
      } else await store.put(w.entity);
    }
  }

  /** Einen Befehl in einer laufenden Transaktion ausführen und in den Postausgang legen. */
  private async runInTx(tx: Tx, input: Command, actor: Member, opId = uuid()): Promise<Result<unknown>> {
    // Dieselbe Eingabeprüfung wie auf dem Server: was hier durchgeht, lehnt der Server nicht wegen der Form ab.
    const parsed = CommandSchema.safeParse(input);
    if (!parsed.success) return fail("validation", parsed.error.issues[0]?.message);
    const cmd = parsed.data;
    const at = this.now().toISOString();
    const res = await execute(cmd, { store: this.storeFor(tx), actor, at, id: idsFor(opId) });
    if (!res.ok) return res;
    await this.applyWrites(tx, res.value.writes);
    const first = res.value.writes[0];
    // Laufnummer: Reihenfolge der Operationen bleibt erhalten, auch bei gleicher Uhrzeit (Foto vor Abschluss).
    const seq = (((await tx.objectStore("meta").get("opSeq")) as number | undefined) ?? 0) + 1;
    await tx.objectStore("meta").put(seq, "opSeq");
    const op: SyncOperation = {
      clientOperationId: opId, orgId: this.orgId, command: cmd, at, actorId: actor.id, status: "pending", createdAt: at, seq,
      entity: first?.kind ?? "org", entityId: first?.entity.id ?? this.orgId, kind: cmd.type,
      touched: touchedIds(res.value.writes), inserted: insertedIds(res.value.writes),
    };
    await tx.objectStore("outbox").put(op);
    return { ok: true, value: res.value.value };
  }

  /**
   * Führt einen Befehl aus. Fotos werden zuerst als eigene Operationen abgelegt (Datei bleibt auf dem Gerät,
   * bis sie hochgeladen ist); schlägt der Befehl fehl, bleibt nichts zurück.
   */
  private async run<T>(build: (photoIds: string[][]) => Command, actor: Member, photoGroups: Blob[][] = []): Promise<Result<T>> {
    const db = await this.dbp;
    const tx = db.transaction([...STORES], "readwrite") as unknown as Tx;
    try {
      const groups: string[][] = [];
      for (const group of photoGroups) {
        const ids: string[] = [];
        for (const blob of group) {
          const opId = uuid();
          const photoId = idsFor(opId)();
          await tx.objectStore("photos").put({ id: photoId, orgId: this.orgId, blob, mime: blob.type || "image/jpeg", size: blob.size, createdAt: this.now().toISOString(), createdBy: actor.id } satisfies StoredPhoto);
          const mime = (["image/jpeg", "image/webp", "image/png"].includes(blob.type) ? blob.type : "image/jpeg") as "image/jpeg";
          const r = await this.runInTx(tx, { type: "photo.add", photoId, mime, size: Math.max(1, blob.size) }, actor, opId);
          if (!r.ok) { tx.abort(); await tx.done.catch(() => undefined); return r as Result<T>; }
          ids.push(photoId);
        }
        groups.push(ids);
      }
      const res = await this.runInTx(tx, build(groups), actor);
      if (!res.ok) { tx.abort(); await tx.done.catch(() => undefined); return res as Result<T>; }
      await tx.done;
      return res as Result<T>;
    } catch (e) {
      try { tx.abort(); } catch { /* schon beendet */ }
      await tx.done.catch(() => undefined);
      return fail("validation", e instanceof Error ? e.message : "Nicht gespeichert");
    }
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
  async orderEvents(orderId?: string) {
    return (await this.all<OrderEvent>("orderEvents")).filter((e) => !orderId || e.orderId === orderId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  async photo(id: string) {
    const db = await this.dbp;
    const p = (await db.get("photos", id)) as StoredPhoto | undefined;
    if (p?.blob) return p.blob;
    if (!this.photoFetcher) return undefined;
    const blob = await this.photoFetcher(id).catch(() => undefined);
    if (blob) await this.putPhotoBlob(id, blob);
    return blob;
  }
  async outbox() {
    return (await this.all<SyncOperation>("outbox")).filter((o) => !!o.command).sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0) || a.createdAt.localeCompare(b.createdAt));
  }

  createSite(draft: SiteDraft, actor: Member) { return this.run<{ site: Location; children: Location[] }>(() => ({ type: "site.create", draft }), actor); }
  setLocationAliases(locationId: string, expectedVersion: number, aliases: string[], actor: Member) {
    return this.run<Location>(() => ({ type: "location.aliases", locationId, expectedVersion, aliases }), actor);
  }
  createLocation(input: LocationInput, actor: Member) { return this.run<Location>(() => ({ type: "location.create", input }), actor); }
  updateLocation(locationId: string, expectedVersion: number, patch: LocationPatch, actor: Member) {
    return this.run<Location>(() => ({ type: "location.update", locationId, expectedVersion, patch }), actor);
  }
  setReportToken(locationId: string, expectedVersion: number, enabled: boolean, actor: Member) {
    return this.run<Location>(() => ({ type: "location.reportToken", locationId, expectedVersion, token: enabled ? newQrToken(28) : null }), actor);
  }
  async updateOrg(patch: { dayEnd?: string; name?: string }, actor: Member) {
    if (patch.dayEnd !== undefined && !/^([01]\d|2[0-3]):[0-5]\d$/.test(patch.dayEnd)) return fail<Organization>("validation", "Uhrzeit im Format HH:MM.");
    const org = await this.org();
    return this.run<Organization>(() => ({ type: "org.settings", expectedVersion: org.version, ...patch }), actor);
  }
  createAsset(draft: AssetDraft, actor: Member) { return this.run<Asset>(() => ({ type: "asset.create", draft, qrToken: newQrToken() }), actor); }
  assessAsset(assetId: string, expectedVersion: number, condition: Condition, note: string | null, actor: Member) {
    return this.run<Asset>(() => ({ type: "asset.assess", assetId, expectedVersion, condition, note }), actor);
  }
  editAsset(assetId: string, expectedVersion: number, patch: AssetPatch, actor: Member) {
    return this.run<Asset>(() => ({ type: "asset.edit", assetId, expectedVersion, patch }), actor);
  }
  editOrder(orderId: string, expectedVersion: number, patch: OrderPatch, actor: Member) {
    return this.run<WorkOrder>(() => ({ type: "order.edit", orderId, expectedVersion, patch }), actor);
  }
  setAssetLife(assetId: string, expectedVersion: number, life: AssetLife, actor: Member) {
    return this.run<Asset>(() => ({ type: "asset.life", assetId, expectedVersion, life }), actor);
  }
  createIssue(draft: IssueDraft, photos: Blob[], actor: Member) {
    return this.run<{ issue: Issue; order: WorkOrder | null }>(([ids]) => ({ type: "issue.create", draft, photoIds: ids ?? [] }), actor, [photos]);
  }
  async dismissIssue(issueId: string, reason: string, actor: Member) {
    if (!reason.trim()) return fail<Issue>("reasonRequired", "Bitte kurz begründen, warum die Meldung geschlossen wird.");
    return this.run<Issue>(() => ({ type: "issue.dismiss", issueId, reason }), actor);
  }
  convertIssue(issueId: string, draft: OrderDraft, actor: Member) { return this.run<WorkOrder>(() => ({ type: "issue.convert", issueId, draft }), actor); }
  createOrder(draft: NewOrderDraft, actor: Member) { return this.run<WorkOrder>(() => ({ type: "order.create", draft }), actor); }
  async transition(orderId: string, expectedVersion: number, action: OrderAction, photos: Blob[], actor: Member) {
    const res = await this.run<{ order: WorkOrder }>(([ids]) => ({ type: "order.transition", orderId, expectedVersion, action, photoIds: ids ?? [] }), actor, [action.type === "submit" ? photos : []]);
    return res.ok ? { ok: true as const, value: res.value.order } : res;
  }
  setOrderRepeat(orderId: string, expectedVersion: number, repeat: Repeat | null, actor: Member) {
    return this.run<WorkOrder>(() => ({ type: "order.repeat", orderId, expectedVersion, repeat }), actor);
  }

  async controlPlans() {
    return (await this.all<ControlPlan>("controlPlans")).filter((p) => p.active).sort((a, b) => a.nextDueAt.localeCompare(b.nextDueAt));
  }
  async controlPlan(id: string) { return (await (await this.dbp).get("controlPlans", id)) as ControlPlan | undefined; }
  async controlRuns(planId?: string) {
    return (await this.all<ControlRun>("controlRuns")).filter((r) => !planId || r.planId === planId).sort((a, b) => b.finishedAt.localeCompare(a.finishedAt));
  }
  createControlPlan(draft: ControlPlanDraft, actor: Member) { return this.run<ControlPlan>(() => ({ type: "control.planCreate", draft }), actor); }
  completeControl(planId: string, expectedVersion: number, results: ResultInput[], actor: Member, extra: { note?: string | null; minutes?: number | null } = {}) {
    return this.run<{ run: ControlRun; orders: WorkOrder[] }>((ids) => ({
      type: "control.complete", planId, expectedVersion, note: extra.note ?? null, minutes: extra.minutes ?? null,
      results: results.map((r, i) => ({ itemId: r.itemId, result: r.result, note: r.note, value: r.value ?? null, photoIds: ids[i] ?? [] })),
    }), actor, results.map((r) => r.photos));
  }
  updateControlPlan(planId: string, expectedVersion: number, draft: ControlPlanDraft, active: boolean, actor: Member) {
    return this.run<ControlPlan>(() => ({ type: "control.planUpdate", planId, expectedVersion, draft, active }), actor);
  }
  pauseControlPlan(planId: string, expectedVersion: number, until: string | null, actor: Member) {
    return this.run<ControlPlan>(() => ({ type: "control.planPause", planId, expectedVersion, until }), actor);
  }
  async allControlPlans() { return (await this.all<ControlPlan>("controlPlans")).sort((a, b) => a.name.localeCompare(b.name, "de")); }

  async contacts() { return (await this.all<Contact>("contacts")).filter((c) => !c.archivedAt).sort((a, b) => a.name.localeCompare(b.name, "de")); }
  createContact(draft: ContactDraft, actor: Member) { return this.run<Contact>(() => ({ type: "contact.create", draft }), actor); }
  updateContact(contactId: string, expectedVersion: number, draft: ContactDraft, archived: boolean, actor: Member) {
    return this.run<Contact>(() => ({ type: "contact.update", contactId, expectedVersion, draft, archived }), actor);
  }

  async stockItems() { return (await this.all<StockItem>("stockItems")).filter((i) => !i.archivedAt).sort((a, b) => a.name.localeCompare(b.name, "de")); }
  async stockMovements(itemId?: string) {
    return (await this.all<StockMovement>("stockMovements")).filter((m) => !itemId || m.itemId === itemId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  createStockItem(draft: StockItemDraft, actor: Member) { return this.run<StockItem>(() => ({ type: "stock.create", draft }), actor); }
  editStockItem(itemId: string, expectedVersion: number, draft: Omit<StockItemDraft, "quantity">, archived: boolean, actor: Member) {
    return this.run<StockItem>(() => ({ type: "stock.edit", itemId, expectedVersion, draft, archived }), actor);
  }
  moveStock(itemId: string, reason: "take" | "add", amount: number, orderId: string | null, actor: Member) {
    return this.run<StockItem>(() => ({ type: "stock.move", itemId, reason, amount, orderId }), actor);
  }
  countStock(itemId: string, expectedVersion: number, quantity: number, actor: Member) {
    return this.run<StockItem>(() => ({ type: "stock.count", itemId, expectedVersion, quantity }), actor);
  }

  async events() { return (await this.all<AreaEvent>("events")).filter((e) => !e.cancelledAt).sort((a, b) => a.startsAt.localeCompare(b.startsAt)); }
  createEvent(draft: AreaEventDraft, actor: Member) { return this.run<AreaEvent>(() => ({ type: "event.create", draft }), actor); }
  updateEvent(eventId: string, expectedVersion: number, draft: AreaEventDraft, actor: Member) { return this.run<AreaEvent>(() => ({ type: "event.update", eventId, expectedVersion, draft }), actor); }
  deleteEvent(eventId: string, expectedVersion: number, actor: Member) { return this.run<AreaEvent>(() => ({ type: "event.delete", eventId, expectedVersion }), actor); }
  async absences() { return (await this.all<Absence>("absences")).sort((a, b) => b.startsAt.localeCompare(a.startsAt)); }
  createAbsence(draft: AbsenceDraft, actor: Member) { return this.run<Absence>(() => ({ type: "absence.create", draft }), actor); }
  endAbsence(absenceId: string, expectedVersion: number, actor: Member) { return this.run<Absence>(() => ({ type: "absence.end", absenceId, expectedVersion }), actor); }

  // ---------------------------------------------------------------------------------------------------------------
  // Abgleich (nur echte Areale, siehe sync.ts)

  /** Noch nicht bestätigte Operationen, in der Reihenfolge ihrer Entstehung. */
  async pending(): Promise<SyncOperation[]> { return (await this.outbox()).filter((o) => o.status === "pending"); }

  async markOperation(id: string, status: SyncOperation["status"], error: string | null = null, message: string | null = null) {
    const db = await this.dbp;
    const op = (await db.get("outbox", id)) as SyncOperation | undefined;
    if (op) await db.put("outbox", { ...op, status, error, message });
  }

  /** Bestätigte Operationen nach einer Woche aufräumen; abgelehnte bleiben sichtbar, bis sie jemand gesehen hat. */
  async pruneOutbox(olderThanDays = 7) {
    const db = await this.dbp;
    const limit = this.now().getTime() - olderThanDays * 86_400_000;
    for (const o of await this.outbox()) if (o.status === "synced" && new Date(o.createdAt).getTime() < limit) await db.delete("outbox", o.clientOperationId);
  }

  async photoMeta(id: string) { return (await (await this.dbp).get("photos", id)) as StoredPhoto | undefined; }
  async putPhotoBlob(id: string, blob: Blob) {
    const db = await this.dbp;
    const p = (await db.get("photos", id)) as StoredPhoto | undefined;
    await db.put("photos", { ...(p ?? { id, orgId: this.orgId, mime: blob.type, size: blob.size, createdAt: this.now().toISOString() }), blob });
  }

  /**
   * Stand vom Server übernehmen. Einträge, an denen noch eine eigene Operation hängt, bleiben unberührt:
   * sonst verschwände eine eben gemachte Änderung bis zum nächsten Abgleich.
   */
  async applyRemote<K extends EntityKind>(kind: K, rows: EntityMap[K][], keep: ReadonlySet<string>) {
    if (!rows.length) return 0;
    const db = await this.dbp;
    const tx = db.transaction(STORE_OF[kind], "readwrite");
    let n = 0;
    for (const r of rows) {
      if (keep.has(`${kind}:${r.id}`)) continue;
      if (kind === "attachment") {
        const existing = (await tx.store.get(r.id)) as StoredPhoto | undefined;
        await tx.store.put({ ...existing, ...r });
      } else await tx.store.put(r);
      n++;
    }
    await tx.done;
    return n;
  }

  /** Vom Server abgelehnte neue Einträge entfernen (Kennungen `kind:id`). */
  async removeLocal(keys: string[]) {
    const db = await this.dbp;
    for (const k of keys) {
      const [kind, id] = k.split(":") as [EntityKind, string];
      if (STORE_OF[kind]) await db.delete(STORE_OF[kind], id);
    }
  }

  async meta<T>(key: string): Promise<T | undefined> { return (await (await this.dbp).get("meta", key)) as T | undefined; }
  async setMeta(key: string, value: unknown) { await (await this.dbp).put("meta", value, key); }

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
  await seedExtras(db, now);
  await seedV13(db, now);
  await seedV14(db, now);
  await seedHistory(db, now);
  await seedEvents(db, now);
  await seedVerlauf(db, now);
}

/**
 * Version 1.3 (ADR 0026): Aufträge mit «Wiederholen» werden zu wiederkehrender Arbeit (wie Migration 3 auf dem Server),
 * dazu zwei Beispiele, wie sie ein Hauswart selbst erfasst: Rasen mähen mit Saison, Wartung Spielplatz mit Einsatz.
 */
async function seedV13(db: IDBPDatabase, now: Date) {
  const tx = db.transaction(["orders", "controlPlans", "meta"], "readwrite");
  for (const o of (await tx.objectStore("orders").getAll()) as WorkOrder[]) {
    if (!o.repeat || o.status === "completed" || o.status === "cancelled") continue;
    const id = `r-${o.id}`;
    if (!(await tx.objectStore("controlPlans").get(id))) {
      const due = new Date(o.dueAt ?? now);
      if (o.repeat.unit === "day") due.setDate(due.getDate() + o.repeat.every);
      else if (o.repeat.unit === "week") due.setDate(due.getDate() + 7 * o.repeat.every);
      else due.setMonth(due.getMonth() + o.repeat.every);
      await tx.objectStore("controlPlans").put({
        id, orgId: o.orgId, createdAt: now.toISOString(), updatedAt: now.toISOString(), version: 0, name: o.title.length >= 3 ? o.title : `${o.title} …`, kind: "work",
        locationId: o.locationId, intervalDays: o.repeat.unit === "day" ? o.repeat.every : o.repeat.unit === "week" ? 7 * o.repeat.every : 30 * o.repeat.every,
        items: [], active: true, lastRunAt: null, nextDueAt: due.toISOString(), schedule: { unit: o.repeat.unit, every: o.repeat.every },
        estimateMinutes: null, ownerId: o.ownerId, assetId: o.assetId, pausedUntil: null,
      } satisfies ControlPlan);
    }
    await tx.objectStore("orders").put({ ...o, repeat: null, version: o.version + 1, updatedAt: now.toISOString() });
  }
  for (const p of demoV13(now)) if (!(await tx.objectStore("controlPlans").get(p.id))) await tx.objectStore("controlPlans").put(p);
  // Demo: Rhythmus und Einsatz für die Beispiele aus 1.0/1.1, damit der Jahresplan stimmt (nur diese festen Ids).
  for (const [id, patch] of Object.entries(DEMO_RHYTHM)) {
    const p = (await tx.objectStore("controlPlans").get(id)) as ControlPlan | undefined;
    if (!p || p.schedule) continue;
    await tx.objectStore("controlPlans").put({ ...p, ...patch, nextDueAt: toSeason(patch.schedule, new Date(p.nextDueAt)).toISOString() });
  }
  await tx.objectStore("meta").put(true, "v13Seeded");
  await tx.done;
}

/**
 * Version 1.4 (ADR 0028): Orte nach Luftbild, Adresse der Schulanlage, Spielplatz-Arbeit auf den Spielplatz.
 * Nur im Demo-Mandanten und nur, was noch dem Auslieferungsstand entspricht.
 */
async function seedV14(db: IDBPDatabase, now: Date) {
  const tx = db.transaction(["locations", "controlPlans", "meta"], "readwrite");
  const site = (await tx.objectStore("locations").get("site")) as Location | undefined;
  if (site?.orgId === DEMO_ORG_ID) {
    for (const l of demoV14Locations) if (!(await tx.objectStore("locations").get(l.id))) await tx.objectStore("locations").put(l);
    if (!site.point && !site.addresses.length) {
      await tx.objectStore("locations").put({ ...site, addresses: [DEMO_SITE_ADDRESS], point: DEMO_SITE_POINT, geoSource: "manual", geoRetrievedAt: now.toISOString(), version: site.version + 1, updatedAt: now.toISOString() });
    }
    const z01 = (await tx.objectStore("locations").get("z01")) as Location | undefined;
    if (z01 && (z01.aliases ?? []).join() === "Pausenplatz,Spielplatz") await tx.objectStore("locations").put({ ...z01, aliases: ["Wiese"], version: z01.version + 1, updatedAt: now.toISOString() });
    for (const id of ["k-spiel", "w-spielplatz-wartung"]) {
      const p = (await tx.objectStore("controlPlans").get(id)) as ControlPlan | undefined;
      if (p && p.locationId === "z01") await tx.objectStore("controlPlans").put({ ...p, locationId: "z04", version: p.version + 1, updatedAt: now.toISOString() });
    }
  }
  await tx.objectStore("meta").put(true, "v14Seeded");
  await tx.done;
}

/** Version 1.7: ein paar Anlässe für die Demo (ADR 0033). */
async function seedEvents(db: IDBPDatabase, now: Date) {
  const tx = db.transaction(["events", "locations", "meta"], "readwrite");
  if (((await tx.objectStore("locations").get("site")) as Location | undefined)?.orgId === DEMO_ORG_ID) {
    for (const e of demoEvents(now)) if (!(await tx.objectStore("events").get(e.id))) await tx.objectStore("events").put(e);
  }
  await tx.objectStore("meta").put(true, "v17Events");
  await tx.done;
}

/** Version 1.4: etwas Erledigtes für «Erledigt» (nur Demo). */
async function seedHistory(db: IDBPDatabase, now: Date) {
  const tx = db.transaction(["orders", "orderEvents", "controlRuns", "locations", "meta"], "readwrite");
  if (((await tx.objectStore("locations").get("site")) as Location | undefined)?.orgId === DEMO_ORG_ID) {
    const h = demoHistory(now);
    for (const o of h.orders) if (!(await tx.objectStore("orders").get(o.id))) await tx.objectStore("orders").put(o);
    for (const r of h.runs) if (!(await tx.objectStore("controlRuns").get(r.id))) await tx.objectStore("controlRuns").put(r);
    for (const e of h.events) if (!(await tx.objectStore("orderEvents").get(e.id))) await tx.objectStore("orderEvents").put(e);
  }
  await tx.objectStore("meta").put(true, "v14History");
  await tx.done;
}

/**
 * Version 1.19: ein halbes Jahr Betrieb (nur Demo), damit Bericht und Monatsrapport etwas zu zeigen haben.
 * Die wiederkehrende Arbeit gilt ab Beginn des Verlaufs, damit Soll und Ist über dieselbe Zeit rechnen.
 */
async function seedVerlauf(db: IDBPDatabase, now: Date) {
  const tx = db.transaction(["orders", "orderEvents", "issues", "controlRuns", "controlPlans", "stockItems", "stockMovements", "locations", "meta"], "readwrite");
  if (((await tx.objectStore("locations").get("site")) as Location | undefined)?.orgId === DEMO_ORG_ID) {
    const plans = (await tx.objectStore("controlPlans").getAll()) as ControlPlan[];
    const stock = (await tx.objectStore("stockItems").getAll()) as StockItem[];
    const v = demoVerlauf(now, plans, stock);
    for (const p of plans) if (p.createdAt > v.planStart) await tx.objectStore("controlPlans").put({ ...p, createdAt: v.planStart });
    for (const o of v.orders) await tx.objectStore("orders").put(o);
    for (const e of v.events) await tx.objectStore("orderEvents").put(e);
    for (const i of v.issues) await tx.objectStore("issues").put(i);
    for (const r of v.runs) await tx.objectStore("controlRuns").put(r);
    for (const m of v.movements) await tx.objectStore("stockMovements").put(m);
  }
  await tx.objectStore("meta").put(true, "v119Verlauf");
  await tx.done;
}

const DEMO_RHYTHM: Record<string, { schedule: NonNullable<ControlPlan["schedule"]>; estimateMinutes: number }> = {
  "k-oeffnung": { schedule: { unit: "day", every: 1, workdays: true }, estimateMinutes: 20 },
  "k-schliessung": { schedule: { unit: "day", every: 1, workdays: true }, estimateMinutes: 20 },
  "k-winter": { schedule: { unit: "day", every: 1, seasonFrom: 11, seasonTo: 3 }, estimateMinutes: 45 },
  "k-spiel": { schedule: { unit: "week", every: 1 }, estimateMinutes: 20 },
  "k-flucht": { schedule: { unit: "week", every: 1 }, estimateMinutes: 30 },
  "k-feuer": { schedule: { unit: "month", every: 1 }, estimateMinutes: 30 },
  "k-zaehler": { schedule: { unit: "month", every: 1 }, estimateMinutes: 15 },
};

/** Version 1.1: Runden, Winterdienst, Zählerstände, Fachfirmen, Verbrauchsmaterial, ein wiederkehrender Auftrag (alles fiktiv). */
async function seedExtras(db: IDBPDatabase, now: Date) {
  const x = demoExtras(now);
  const tx = db.transaction(["controlPlans", "contacts", "stockItems", "stockMovements", "orders", "meta"], "readwrite");
  for (const p of x.plans) if (!(await tx.objectStore("controlPlans").get(p.id))) await tx.objectStore("controlPlans").put(p);
  for (const c of x.contacts) await tx.objectStore("contacts").put(c);
  for (const i of x.stock) await tx.objectStore("stockItems").put(i);
  for (const m of x.movements) await tx.objectStore("stockMovements").put(m);
  for (const o of x.orders) if (!(await tx.objectStore("orders").get(o.id))) await tx.objectStore("orders").put(o);
  await tx.objectStore("meta").put(true, "v11Seeded");
  await tx.done;
}
