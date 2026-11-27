import type {
  Asset, AssetDraft, AssetEvent, AssetLife, Condition, ControlPlan, ControlPlanDraft, ControlResultValue, ControlRun, Issue, IssueDraft, Location, Member, OrderAction, OrderEvent,
  Organization, Priority, SiteDraft, SiteProblem, TransitionError, WorkOrder,
} from "@a-real/domain";

export type RepoError = TransitionError | "notFound" | "forbidden" | "conflict" | "validation";
export type Result<T> = { ok: true; value: T } | { ok: false; error: RepoError; message?: string; problems?: SiteProblem[] };

/** Eine lokal festgehaltene Änderung, die noch an einen Server gehen muss. */
export interface SyncOperation {
  clientOperationId: string;
  orgId: string;
  entity: "asset" | "issue" | "workOrder" | "attachment" | "location" | "controlPlan" | "controlRun" | "organization";
  entityId: string;
  kind: string;
  expectedVersion: number | null;
  payload: unknown;
  status: "pending" | "synced" | "failed";
  createdAt: string;
}

export interface StoredPhoto { id: string; orgId: string; blob: Blob; mime: string; size: number; createdAt: string }

export interface ResultInput { itemId: string; result: ControlResultValue; note: string | null; photos: Blob[] }

export interface OrderDraft { title: string; priority: Priority; ownerId: string | null; dueAt: string | null }
export interface NewOrderDraft extends OrderDraft { locationId: string; assetId: string | null }

/**
 * Einzige Schnittstelle zwischen Oberfläche und Daten. Heute lokal (IndexedDB),
 * später gegen die API: die Oberfläche merkt den Unterschied nicht.
 */
export interface Repository {
  org(): Promise<Organization>;
  members(): Promise<Member[]>;
  locations(): Promise<Location[]>;
  /** Legt Standort, Gebäude und Aussenzonen in einem Schritt an (Onboarding). Nur Leitung. */
  createSite(draft: SiteDraft, actor: Member): Promise<Result<{ site: Location; children: Location[] }>>;
  /** Rufnamen eines Orts setzen (wie das Team ihn nennt). Leitung und Hauswartung. */
  setLocationAliases(locationId: string, expectedVersion: number, aliases: string[], actor: Member): Promise<Result<Location>>;
  /** Einstellungen des Teams, z. B. Tagesende. Nur Leitung. */
  updateOrg(patch: { dayEnd?: string }, actor: Member): Promise<Result<Organization>>;
  assets(): Promise<Asset[]>;
  asset(id: string): Promise<Asset | undefined>;
  assetByToken(token: string): Promise<Asset | undefined>;
  findDuplicateSerial(serial: string): Promise<Asset | undefined>;
  createAsset(draft: AssetDraft, actor: Member): Promise<Result<Asset>>;
  assetEvents(assetId: string): Promise<AssetEvent[]>;
  /** Zustand eines Objekts vor Ort beurteilen. Hauswartung und Leitung. */
  assessAsset(assetId: string, expectedVersion: number, condition: Condition, note: string | null, actor: Member): Promise<Result<Asset>>;
  /** Lager: Anschaffungsjahr und Nutzungsdauer setzen oder leeren. */
  setAssetLife(assetId: string, expectedVersion: number, life: AssetLife, actor: Member): Promise<Result<Asset>>;
  issues(): Promise<Issue[]>;
  createIssue(draft: IssueDraft, photos: Blob[], actor: Member): Promise<Result<{ issue: Issue; order: WorkOrder | null }>>;
  /** Meldung ohne Auftrag schliessen (doppelt, kein Mangel). Nur Leitung, mit Begründung. */
  dismissIssue(issueId: string, reason: string, actor: Member): Promise<Result<Issue>>;
  convertIssue(issueId: string, draft: OrderDraft, actor: Member): Promise<Result<WorkOrder>>;
  /** Auftrag ohne Meldung, z. B. Winterdienst aus einem Wetterhinweis. Nur Leitung. */
  createOrder(draft: NewOrderDraft, actor: Member): Promise<Result<WorkOrder>>;
  orders(): Promise<WorkOrder[]>;
  order(id: string): Promise<WorkOrder | undefined>;
  orderEvents(orderId: string): Promise<OrderEvent[]>;
  transition(orderId: string, expectedVersion: number, action: OrderAction, photos: Blob[], actor: Member): Promise<Result<WorkOrder>>;
  /** Kontrollen: Pläne (was, wo, wie oft) und Durchgänge. */
  controlPlans(): Promise<ControlPlan[]>;
  controlPlan(id: string): Promise<ControlPlan | undefined>;
  controlRuns(planId?: string): Promise<ControlRun[]>;
  createControlPlan(draft: ControlPlanDraft, actor: Member): Promise<Result<ControlPlan>>;
  /** Hält einen Durchgang fest, macht aus jedem Mangel einen Auftrag und setzt die nächste Fälligkeit. */
  completeControl(planId: string, expectedVersion: number, results: ResultInput[], actor: Member): Promise<Result<{ run: ControlRun; orders: WorkOrder[] }>>;
  photo(id: string): Promise<Blob | undefined>;
  outbox(): Promise<SyncOperation[]>;
  resetDemo(): Promise<void>;
}
