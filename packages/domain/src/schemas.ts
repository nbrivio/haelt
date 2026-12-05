import { z } from "zod";

export const Role = z.enum(["lead", "caretaker", "cleaning"]);
export type Role = z.infer<typeof Role>;

export const LocationType = z.enum(["site", "building", "zone", "floor", "room"]);
export const Condition = z.enum(["unknown", "good", "fair", "poor", "unsafe"]);
export const AssetLifecycle = z.enum(["active", "outOfService", "retired"]);
export const TaskStatus = z.enum(["open", "assigned", "inProgress", "blocked", "review", "completed", "cancelled"]);
export const Priority = z.enum(["low", "normal", "high", "critical"]);
export const IssueStatus = z.enum(["new", "triaged", "linked", "resolved", "dismissed"]);
export type LocationType = z.infer<typeof LocationType>;
export type Condition = z.infer<typeof Condition>;
export type AssetLifecycle = z.infer<typeof AssetLifecycle>;
export type TaskStatus = z.infer<typeof TaskStatus>;
export type Priority = z.infer<typeof Priority>;
export type IssueStatus = z.infer<typeof IssueStatus>;
/** Art der Meldung: eine Kachel beim Melden. «hazard» geht immer mit hazard = true. */
export const IssueKind = z.enum(["defect", "dirty", "missing", "hazard"]);
export type IssueKind = z.infer<typeof IssueKind>;

const Base = z.object({
  id: z.string().min(1),
  orgId: z.string().min(1),
  createdAt: z.string(),
  updatedAt: z.string(),
  version: z.number().int().nonnegative(),
});

export const Organization = Base.omit({ orgId: true }).extend({
  name: z.string().min(1),
  locale: z.string(),
  timezone: z.string(),
  isDemo: z.boolean(),
  /** Tagesende für Termine «heute», «morgen», «bis Freitag» (HH:MM, Ortszeit). Fehlt: 17:00. */
  dayEnd: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
});
export type Organization = z.infer<typeof Organization>;

export const Member = Base.extend({
  displayName: z.string().min(1),
  role: Role,
  active: z.boolean(),
  /** Konto (Supabase) der Person. Fehlt in der Demo und bei Personen ohne eigenes Konto. */
  userId: z.string().nullable().optional(),
});
/** Absender von Meldungen ohne Konto (QR an der Tür). Kein Konto, nie aktiv, nie zuweisbar. */
export const EXTERNAL_MEMBER_ID = "extern";
export type Member = z.infer<typeof Member>;

/** WGS84, so wie Karte und Bundesdienste sie liefern. */
export const GeoPoint = z.object({
  lat: z.number().min(45.7).max(47.9),
  lon: z.number().min(5.8).max(10.6),
});
export type GeoPoint = z.infer<typeof GeoPoint>;

/** Eidgenössischer Gebäudeidentifikator aus dem GWR: nur Ziffern, höchstens 9 Stellen. */
export const Egid = z.string().regex(/^[1-9]\d{0,8}$/, "EGID ungültig");

/**
 * Herkunft der Lage eines Standorts. «gwr»: amtlich (BFS, Gebäude- und Wohnungsregister),
 * «manual»: von Hand gesetzt, «demo»: fiktive Demo-Daten. Wird in der Oberfläche immer angezeigt.
 */
export const GeoSource = z.enum(["gwr", "manual", "demo"]);
export type GeoSource = z.infer<typeof GeoSource>;

export const Location = Base.extend({
  parentId: z.string().nullable(),
  type: LocationType,
  name: z.string().min(1),
  code: z.string().min(1),
  archivedAt: z.string().nullable(),
  /** Nur bei Gebäuden: Schlüssel zum amtlichen Register und später zum 3D-Modell (swissBUILDINGS3D). */
  egid: Egid.nullable(),
  point: GeoPoint.nullable(),
  /** Amtliche Adressen; ein Gebäude kann mehrere Eingänge haben. */
  addresses: z.array(z.string()),
  geoSource: GeoSource.nullable(),
  /** Wann die amtlichen Angaben abgerufen wurden (ISO). */
  geoRetrievedAt: z.string().nullable(),
  /** Rufnamen, wie das Team den Ort im Alltag nennt («LZ», «Altbau»). Optional, rückwärtskompatibel. */
  aliases: z.array(z.string()).optional(),
  /** Schlüssel im QR an der Tür: Meldungen ohne Konto (Phase C). Fehlt: keine Meldung von aussen. */
  reportToken: z.string().nullable().optional(),
  /** Nur beim Areal: Absprünge für alle (Gebäudeleittechnik, Schulkalender, Shop), gepflegt von der Leitung (ADR 0028). */
  links: z.array(z.lazy(() => SiteLink)).optional(),
});
export type Location = z.infer<typeof Location>;

/** Absprung zu einem anderen Werkzeug: nur https, damit kein Skript und keine unsichere Seite hinter einem Namen steckt. */
export const SiteLink = z.object({
  title: z.string().trim().min(1, "Name fehlt").max(40, "Name ist zu lang (höchstens 40 Zeichen)"),
  url: z.string().trim().max(500, "Adresse ist zu lang").url("Adresse prüfen").refine((u) => /^https:\/\/[^\s/$.?#][^\s]*$/i.test(u), "Nur Adressen mit https://"),
});
export type SiteLink = z.infer<typeof SiteLink>;

const AcquiredYear = z.number().int().min(1950, "Jahr vor 1950").max(2100, "Jahr prüfen");
const LifespanYears = z.number().int().min(1, "Mindestens 1 Jahr").max(80, "Höchstens 80 Jahre");

export const Asset = Base.extend({
  assetTag: z.string().min(1),
  qrToken: z.string().min(16),
  name: z.string().min(1),
  category: z.string().min(1),
  locationId: z.string().min(1),
  serialNumber: z.string().nullable(),
  manufacturer: z.string().nullable(),
  condition: Condition,
  assessedAt: z.string().nullable(),
  lifecycle: AssetLifecycle,
  notes: z.string().nullable(),
  /** Lager: Anschaffungsjahr und erwartete Nutzungsdauer in Jahren. Beide freiwillig, rückwärtskompatibel. */
  acquiredYear: AcquiredYear.nullable().optional(),
  lifespanYears: LifespanYears.nullable().optional(),
});
export type Asset = z.infer<typeof Asset>;

/** Angaben, aus denen sich «Ersatz nötig» ergibt. */
export const AssetLife = z.object({ acquiredYear: AcquiredYear.nullable(), lifespanYears: LifespanYears.nullable() });
export type AssetLife = z.infer<typeof AssetLife>;

/** Eingabe für ein neues Objekt: bewusst wenige Pflichtfelder (J02). */
export const AssetDraft = z.object({
  name: z.string().trim().min(1, "Name fehlt"),
  category: z.string().trim().min(1, "Kategorie fehlt"),
  locationId: z.string().min(1, "Wähle einen Ort"),
  condition: Condition,
  serialNumber: z.string().trim().nullable(),
  manufacturer: z.string().trim().nullable(),
  notes: z.string().trim().nullable(),
  acquiredYear: AcquiredYear.nullable().optional(),
  lifespanYears: LifespanYears.nullable().optional(),
});
export type AssetDraft = z.infer<typeof AssetDraft>;

/** Stammdaten eines Objekts ändern: alles, was auf der Objektseite steht, ausser Zustand (eigene Beurteilung) und Inventar-ID. */
export const AssetPatch = z.object({
  name: z.string().trim().min(1, "Name fehlt").max(160),
  category: z.string().trim().min(1, "Kategorie fehlt").max(80),
  locationId: z.string().min(1, "Wähle einen Ort"),
  serialNumber: z.string().trim().max(120).nullable(),
  manufacturer: z.string().trim().max(120).nullable(),
  notes: z.string().trim().max(4000).nullable(),
  acquiredYear: AcquiredYear.nullable(),
  lifespanYears: LifespanYears.nullable(),
});
export type AssetPatch = z.infer<typeof AssetPatch>;

/** Einen laufenden Auftrag korrigieren: was, wo, wie dringend, bis wann. Wer ihn macht, läuft über «Zuweisen». */
export const OrderPatch = z.object({
  title: z.string().trim().min(1, "Titel fehlt").max(200),
  locationId: z.string().min(1, "Wähle einen Ort"),
  priority: Priority,
  dueAt: z.string().datetime().nullable(),
});
export type OrderPatch = z.infer<typeof OrderPatch>;

export const AssetEvent = Base.extend({
  assetId: z.string(),
  type: z.enum(["created", "moved", "conditionChanged", "issueReported", "orderCompleted", "edited", "retired"]),
  summary: z.string(),
  actorId: z.string(),
  relatedOrderId: z.string().nullable(),
});
export type AssetEvent = z.infer<typeof AssetEvent>;

export const Issue = Base.extend({
  locationId: z.string(),
  assetId: z.string().nullable(),
  reporterId: z.string(),
  description: z.string().min(1),
  hazard: z.boolean(),
  /** Fehlt bei Meldungen von vor System 2.0. */
  kind: IssueKind.nullable().optional(),
  status: IssueStatus,
  photoIds: z.array(z.string()),
  relatedOrderId: z.string().nullable(),
  /** Begründung, wenn die Leitung eine Meldung ohne Auftrag schliesst. */
  dismissReason: z.string().nullable().optional(),
  /** Meldung von aussen: wer gemeldet hat («Frau Huber, 3. Klasse»), freiwillig. */
  reporterContact: z.string().nullable().optional(),
  /** Meldung von aussen: Schlüssel für die Statusseite der meldenden Person. */
  statusToken: z.string().nullable().optional(),
});
export type Issue = z.infer<typeof Issue>;

export const IssueDraft = z.object({
  locationId: z.string().min(1, "Ort fehlt"),
  assetId: z.string().nullable(),
  description: z.string().trim().min(3, "Beschreibung fehlt"),
  hazard: z.boolean(),
  kind: IssueKind.nullable().optional(),
}).refine((d) => d.kind !== "hazard" || d.hazard, { message: "Art «Gefahr» verlangt die Gefahrenmeldung", path: ["hazard"] });
export type IssueDraft = z.infer<typeof IssueDraft>;

/** Wiederkehrender Auftrag: der nächste entsteht beim Abschluss des laufenden (keine Lawine nach den Ferien). */
export const Repeat = z.object({
  unit: z.enum(["day", "week", "month"]),
  every: z.number().int().min(1).max(12),
});
export type Repeat = z.infer<typeof Repeat>;

export const WorkOrder = Base.extend({
  sourceIssueId: z.string().nullable(),
  locationId: z.string(),
  assetId: z.string().nullable(),
  title: z.string().min(1),
  priority: Priority,
  status: TaskStatus,
  ownerId: z.string().nullable(),
  dueAt: z.string().nullable(),
  blockedReason: z.string().nullable(),
  completionSummary: z.string().nullable(),
  evidencePhotoIds: z.array(z.string()),
  reviewedById: z.string().nullable(),
  cancelReason: z.string().nullable(),
  /** Wiederholen (Phase B). Fehlt: einmalig. */
  repeat: Repeat.nullable().optional(),
  /** Vorgänger in der Reihe; der Nachfolger entsteht genau einmal. */
  repeatOf: z.string().nullable().optional(),
  /** «Wartet auf Firma»: wer und bis wann. Danach steht der Auftrag wieder in «Offen». */
  waitContactId: z.string().nullable().optional(),
  waitUntil: z.string().nullable().optional(),
});
export type WorkOrder = z.infer<typeof WorkOrder>;

export const OrderEvent = Base.extend({
  orderId: z.string(),
  action: z.string(),
  fromStatus: TaskStatus.nullable(),
  toStatus: TaskStatus,
  actorId: z.string(),
  note: z.string().nullable(),
});
export type OrderEvent = z.infer<typeof OrderEvent>;
