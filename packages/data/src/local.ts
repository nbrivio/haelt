import { openDB, type IDBPDatabase } from "idb";
import {
  AssetDraft, IssueDraft, can, transitionOrder,
  type Asset, type AssetEvent, type Issue, type Location, type Member, type OrderAction, type OrderEvent,
  type Organization, type WorkOrder,
} from "@haelt/domain";
import { DEMO_ORG_ID, demoAssetEvents, demoAssets, demoIssues, demoLocations, demoMembers, demoOrders, demoOrg } from "./seed";
import type { OrderDraft, Repository, Result, StoredPhoto, SyncOperation } from "./types";

const STORES = ["org", "members", "locations", "assets", "assetEvents", "issues", "orders", "orderEvents", "photos", "outbox", "meta"] as const;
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
    this.dbp = openDB(`haelt:${orgId}:${userKey}`, 1, {
      upgrade(db) {
        for (const s of STORES) {
          if (s === "outbox") db.createObjectStore(s, { keyPath: "clientOperationId" });
          else if (s === "meta") db.createObjectStore(s);
          else db.createObjectStore(s, { keyPath: "id" });
        }
      },
    }).then(async (db) => {
      if (orgId === DEMO_ORG_ID && !(await db.get("meta", "seeded"))) await seed(db);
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

  async createAsset(input: AssetDraft, actor: Member): Promise<Result<Asset>> {
    if (!this.mine(actor) || !can(actor.role, "asset.create")) return err("forbidden");
    const parsed = AssetDraft.safeParse(input);
    if (!parsed.success) return err("validation", parsed.error.issues[0]?.message);
    const d = parsed.data;
    const db = await this.dbp;
    const tx = db.transaction(["assets", "assetEvents", "locations", "outbox", "meta"], "readwrite");
    if (!(await tx.objectStore("locations").get(d.locationId))) return err("notFound", "Standort unbekannt");
    const n = (((await tx.objectStore("meta").get("assetCounter")) as number | undefined) ?? 0) + 1;
    await tx.objectStore("meta").put(n, "assetCounter");
    const b = this.base();
    const asset: Asset = {
      ...b, ...d, serialNumber: d.serialNumber || null, manufacturer: d.manufacturer || null, notes: d.notes || null,
      assetTag: `HT-${String(n).padStart(6, "0")}`, qrToken: newQrToken(),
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

  async resetDemo() {
    if (this.orgId !== DEMO_ORG_ID) return;
    const db = await this.dbp;
    const tx = db.transaction([...STORES], "readwrite");
    for (const s of STORES) await tx.objectStore(s).clear();
    await tx.done;
    await seed(db);
  }
}

async function seed(db: IDBPDatabase) {
  const tx = db.transaction([...STORES], "readwrite");
  await tx.objectStore("org").put(demoOrg);
  for (const m of demoMembers) await tx.objectStore("members").put(m);
  for (const l of demoLocations) await tx.objectStore("locations").put(l);
  for (const a of demoAssets) await tx.objectStore("assets").put(a);
  for (const e of demoAssetEvents) await tx.objectStore("assetEvents").put(e);
  for (const o of demoOrders) await tx.objectStore("orders").put(o);
  for (const i of demoIssues) await tx.objectStore("issues").put(i);
  await tx.objectStore("meta").put(demoAssets.length, "assetCounter");
  await tx.objectStore("meta").put(true, "seeded");
  await tx.done;
}
