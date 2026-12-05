import type {
  Absence, AbsenceDraft, AreaEvent, AreaEventDraft, Asset, AssetDraft, AssetEvent, AssetLife, AssetPatch, Command, OrderPatch, Condition, Contact, ContactDraft, ControlPlan, ControlPlanDraft, ControlResultValue, ControlRun,
  EntityKind, Issue, LocationInput, LocationPatch, IssueDraft, Location, Member, NewOrderDraft, OrderAction, OrderDraft, OrderEvent, Organization, Repeat, Result, SiteDraft, StockItem, StockItemDraft,
  StockMovement, WorkOrder,
} from "@a-real/domain";

export type { RepoError, Result, OrderDraft, NewOrderDraft } from "@a-real/domain";

/**
 * Eine lokal ausgeführte Operation, die (bei einem echten Areal) an den Server geht.
 * Der Befehl ist das Einzige, was gesendet wird; der Server führt ihn mit derselben Logik erneut aus.
 */
export interface SyncOperation {
  clientOperationId: string;
  orgId: string;
  command: Command;
  /** Zeitpunkt der Handlung auf dem Gerät. */
  at: string;
  actorId: string;
  status: "pending" | "synced" | "failed";
  /** Bei «failed»: Grund vom Server (Fehlercode und Text). */
  error?: string | null;
  message?: string | null;
  createdAt: string;
  /** Laufnummer auf dem Gerät: bestimmt die Reihenfolge beim Senden. */
  seq?: number;
  /** Für die Anzeige: erster betroffener Eintrag. */
  entity: EntityKind;
  entityId: string;
  kind: string;
  /** Alle betroffenen Einträge (`kind:id`), damit der Abgleich sie nicht mit einem älteren Stand überschreibt. */
  touched: string[];
  /** Neu angelegte Einträge; bei Ablehnung durch den Server werden sie auf dem Gerät wieder entfernt. */
  inserted: string[];
}

export interface StoredPhoto { id: string; orgId: string; blob?: Blob; mime: string; size: number; createdAt: string; createdBy?: string; updatedAt?: string; version?: number }

export interface ResultInput { itemId: string; result: ControlResultValue; note: string | null; photos: Blob[]; value?: number | null }

/**
 * Einzige Schnittstelle zwischen Oberfläche und Daten. Lokal (IndexedDB) mit Postausgang;
 * bei einem echten Areal gleicht `Sync` den Postausgang mit dem Server ab. Die Oberfläche merkt den Unterschied nicht.
 */
export interface Repository {
  readonly orgId: string;
  org(): Promise<Organization>;
  members(): Promise<Member[]>;
  locations(): Promise<Location[]>;
  /** Legt Standort, Gebäude und Aussenzonen in einem Schritt an (Onboarding). Nur Leitung. */
  createSite(draft: SiteDraft, actor: Member): Promise<Result<{ site: Location; children: Location[] }>>;
  /** Rufnamen eines Orts setzen (wie das Team ihn nennt). Leitung und Hauswartung. */
  setLocationAliases(locationId: string, expectedVersion: number, aliases: string[], actor: Member): Promise<Result<Location>>;
  /** Areal verwalten: Ort anlegen (Gebäude und Zonen: Leitung; Räume: auch Hauswartung). */
  createLocation(input: LocationInput, actor: Member): Promise<Result<Location>>;
  /** Ort ändern: Name, Code, Lage, Adresse, verschieben, archivieren. */
  updateLocation(locationId: string, expectedVersion: number, patch: LocationPatch, actor: Member): Promise<Result<Location>>;
  /** QR für Meldungen von aussen an einem Ort ein- oder ausschalten. Nur Leitung. */
  setReportToken(locationId: string, expectedVersion: number, enabled: boolean, actor: Member): Promise<Result<Location>>;
  /** Einstellungen des Teams, z. B. Tagesende. Nur Leitung. */
  updateOrg(patch: { dayEnd?: string; name?: string }, actor: Member): Promise<Result<Organization>>;
  assets(): Promise<Asset[]>;
  asset(id: string): Promise<Asset | undefined>;
  assetByToken(token: string): Promise<Asset | undefined>;
  findDuplicateSerial(serial: string): Promise<Asset | undefined>;
  createAsset(draft: AssetDraft, actor: Member): Promise<Result<Asset>>;
  assetEvents(assetId: string): Promise<AssetEvent[]>;
  assessAsset(assetId: string, expectedVersion: number, condition: Condition, note: string | null, actor: Member): Promise<Result<Asset>>;
  editAsset(assetId: string, expectedVersion: number, patch: AssetPatch, actor: Member): Promise<Result<Asset>>;
  editOrder(orderId: string, expectedVersion: number, patch: OrderPatch, actor: Member): Promise<Result<WorkOrder>>;
  setAssetLife(assetId: string, expectedVersion: number, life: AssetLife, actor: Member): Promise<Result<Asset>>;
  issues(): Promise<Issue[]>;
  createIssue(draft: IssueDraft, photos: Blob[], actor: Member): Promise<Result<{ issue: Issue; order: WorkOrder | null }>>;
  dismissIssue(issueId: string, reason: string, actor: Member): Promise<Result<Issue>>;
  convertIssue(issueId: string, draft: OrderDraft, actor: Member): Promise<Result<WorkOrder>>;
  createOrder(draft: NewOrderDraft, actor: Member): Promise<Result<WorkOrder>>;
  orders(): Promise<WorkOrder[]>;
  order(id: string): Promise<WorkOrder | undefined>;
  /** Verlauf eines Auftrags; ohne Kennung: alle (Auswertung). */
  orderEvents(orderId?: string): Promise<OrderEvent[]>;
  transition(orderId: string, expectedVersion: number, action: OrderAction, photos: Blob[], actor: Member): Promise<Result<WorkOrder>>;
  /** Wiederholen setzen oder entfernen. Nur Leitung. */
  setOrderRepeat(orderId: string, expectedVersion: number, repeat: Repeat | null, actor: Member): Promise<Result<WorkOrder>>;
  controlPlans(): Promise<ControlPlan[]>;
  controlPlan(id: string): Promise<ControlPlan | undefined>;
  controlRuns(planId?: string): Promise<ControlRun[]>;
  createControlPlan(draft: ControlPlanDraft, actor: Member): Promise<Result<ControlPlan>>;
  /** Erledigen: Checkliste in beliebiger Reihenfolge; nicht Beantwortetes bleibt «offen». Ohne Checkliste: results leer. */
  completeControl(planId: string, expectedVersion: number, results: ResultInput[], actor: Member, extra?: { note?: string | null; minutes?: number | null }): Promise<Result<{ run: ControlRun; orders: WorkOrder[] }>>;
  /** Wiederkehrende Arbeit ändern oder beenden (active = false). Nur Leitung. */
  updateControlPlan(planId: string, expectedVersion: number, draft: ControlPlanDraft, active: boolean, actor: Member): Promise<Result<ControlPlan>>;
  /** Aussetzen bis (Ferien) oder fortsetzen (null). Nur Leitung. */
  pauseControlPlan(planId: string, expectedVersion: number, until: string | null, actor: Member): Promise<Result<ControlPlan>>;
  /** Alle, auch beendete (für «Wiederkehrend» und Export). */
  allControlPlans(): Promise<ControlPlan[]>;
  /** Fachfirmen und Ansprechpersonen. */
  contacts(): Promise<Contact[]>;
  createContact(draft: ContactDraft, actor: Member): Promise<Result<Contact>>;
  updateContact(contactId: string, expectedVersion: number, draft: ContactDraft, archived: boolean, actor: Member): Promise<Result<Contact>>;
  /** Verbrauchsmaterial. */
  stockItems(): Promise<StockItem[]>;
  stockMovements(itemId?: string): Promise<StockMovement[]>;
  createStockItem(draft: StockItemDraft, actor: Member): Promise<Result<StockItem>>;
  editStockItem(itemId: string, expectedVersion: number, draft: Omit<StockItemDraft, "quantity">, archived: boolean, actor: Member): Promise<Result<StockItem>>;
  moveStock(itemId: string, reason: "take" | "add", amount: number, orderId: string | null, actor: Member): Promise<Result<StockItem>>;
  countStock(itemId: string, expectedVersion: number, quantity: number, actor: Member): Promise<Result<StockItem>>;
  /** Abwesenheiten mit Stellvertretung. */
  events(): Promise<AreaEvent[]>;
  createEvent(draft: AreaEventDraft, actor: Member): Promise<Result<AreaEvent>>;
  updateEvent(eventId: string, expectedVersion: number, draft: AreaEventDraft, actor: Member): Promise<Result<AreaEvent>>;
  deleteEvent(eventId: string, expectedVersion: number, actor: Member): Promise<Result<AreaEvent>>;
  absences(): Promise<Absence[]>;
  createAbsence(draft: AbsenceDraft, actor: Member): Promise<Result<Absence>>;
  endAbsence(absenceId: string, expectedVersion: number, actor: Member): Promise<Result<Absence>>;
  photo(id: string): Promise<Blob | undefined>;
  outbox(): Promise<SyncOperation[]>;
  resetDemo(): Promise<void>;
}
