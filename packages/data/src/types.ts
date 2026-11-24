import type {
  Asset, AssetDraft, AssetEvent, Issue, IssueDraft, Location, Member, OrderAction, OrderEvent,
  Organization, Priority, TransitionError, WorkOrder,
} from "@haelt/domain";

export type RepoError = TransitionError | "notFound" | "forbidden" | "conflict" | "validation";
export type Result<T> = { ok: true; value: T } | { ok: false; error: RepoError; message?: string };

/** Eine lokal festgehaltene Änderung, die noch an einen Server gehen muss. */
export interface SyncOperation {
  clientOperationId: string;
  orgId: string;
  entity: "asset" | "issue" | "workOrder" | "attachment";
  entityId: string;
  kind: string;
  expectedVersion: number | null;
  payload: unknown;
  status: "pending" | "synced" | "failed";
  createdAt: string;
}

export interface StoredPhoto { id: string; orgId: string; blob: Blob; mime: string; size: number; createdAt: string }

export interface OrderDraft { title: string; priority: Priority; ownerId: string | null; dueAt: string | null }

/**
 * Einzige Schnittstelle zwischen Oberfläche und Daten. Heute lokal (IndexedDB),
 * später gegen die API: die Oberfläche merkt den Unterschied nicht.
 */
export interface Repository {
  org(): Promise<Organization>;
  members(): Promise<Member[]>;
  locations(): Promise<Location[]>;
  assets(): Promise<Asset[]>;
  asset(id: string): Promise<Asset | undefined>;
  assetByToken(token: string): Promise<Asset | undefined>;
  findDuplicateSerial(serial: string): Promise<Asset | undefined>;
  createAsset(draft: AssetDraft, actor: Member): Promise<Result<Asset>>;
  assetEvents(assetId: string): Promise<AssetEvent[]>;
  issues(): Promise<Issue[]>;
  createIssue(draft: IssueDraft, photos: Blob[], actor: Member): Promise<Result<{ issue: Issue; order: WorkOrder | null }>>;
  convertIssue(issueId: string, draft: OrderDraft, actor: Member): Promise<Result<WorkOrder>>;
  orders(): Promise<WorkOrder[]>;
  order(id: string): Promise<WorkOrder | undefined>;
  orderEvents(orderId: string): Promise<OrderEvent[]>;
  transition(orderId: string, expectedVersion: number, action: OrderAction, photos: Blob[], actor: Member): Promise<Result<WorkOrder>>;
  photo(id: string): Promise<Blob | undefined>;
  outbox(): Promise<SyncOperation[]>;
  resetDemo(): Promise<void>;
}
