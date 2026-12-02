import { controlTemplates, toSeason, type ControlPlan } from "@a-real/domain";
import type { Asset, AssetEvent, Contact, Issue, Location, Member, Organization, StockItem, StockMovement, WorkOrder } from "@a-real/domain";

/**
 * Demo-Mandant. Die fünf Bereiche entsprechen der öffentlichen Infrastruktur-Seite der Schule;
 * Räume, Objekte, Personen und Aufträge sind FIKTIV und in der Oberfläche als Demo gekennzeichnet.
 * Bewusst ohne EGID und Koordinaten: amtliche Gebäude kommen nur über das Onboarding hinzu.
 */
export const DEMO_ORG_ID = "demo-roggwil";
const t = "2026-11-24T06:00:00.000Z";
const base = { orgId: DEMO_ORG_ID, createdAt: t, updatedAt: t, version: 0 };

export const demoOrg: Organization = {
  id: DEMO_ORG_ID, createdAt: t, updatedAt: t, version: 0,
  name: "Primarschule Roggwil", locale: "de-CH", timezone: "Europe/Zurich", isDemo: true,
};

export const demoMembers: Member[] = [
  { ...base, id: "m-lead", displayName: "M. Keller", role: "lead", active: true },
  { ...base, id: "m-care", displayName: "A. Brunner", role: "caretaker", active: true },
  { ...base, id: "m-clean", displayName: "S. Meier", role: "cleaning", active: true },
  { ...base, id: "m-care2", displayName: "L. Rossi", role: "caretaker", active: true },
];

/** Rufnamen der Demo: so nennt das Team die Orte im Alltag. */
export const demoAliases: Record<string, string[]> = {
  b01: ["Altbau"], b02: ["Neubau"], b03: ["Kindergarten", "Verwaltung"], b04: ["Turnhalle", "TH"], z01: ["Pausenplatz", "Spielplatz"],
  "b01-werk": ["Werken"], "b02-104": ["3. Klasse"], "b03-kueche": ["Küche"], "b04-gr": ["GR"], "b04-g2": ["Garderobe Mädchen"],
};

const loc = (id: string, parentId: string | null, type: Location["type"], code: string, name: string): Location =>
  ({ ...base, id, parentId, type, code, name, archivedAt: null, egid: null, point: null, addresses: [], geoSource: null, geoRetrievedAt: null, aliases: demoAliases[id] ?? [] });

export const demoLocations: Location[] = [
  loc("site", null, "site", "ROG", "Schulanlage Roggwil"),
  loc("b01", "site", "building", "B01", "Altes Schulhaus"),
  loc("b02", "site", "building", "B02", "Neues Schulhaus"),
  loc("b03", "site", "building", "B03", "Kindergarten & Verwaltung"),
  loc("b04", "site", "building", "B04", "Dreifachturnhalle"),
  loc("z01", "site", "zone", "Z01", "Aussenbereich"),
  loc("b01-werk", "b01", "room", "B01-W1", "Werkraum"),
  loc("b01-bib", "b01", "room", "B01-BI", "Bibliothek"),
  loc("b02-104", "b02", "room", "B02-104", "Zimmer 3. Klasse"),
  loc("b03-kueche", "b03", "room", "B03-K1", "Schulküche"),
  loc("b04-h2", "b04", "room", "B04-H2", "Halle 2"),
  loc("b04-gr", "b04", "room", "B04-GR", "Geräteraum"),
  loc("b04-g2", "b04", "room", "B04-G2", "Garderobe 2"),
];

const asset = (n: number, name: string, category: string, locationId: string, condition: Asset["condition"], acquiredYear: number | null = null, lifespanYears: number | null = null): Asset => ({
  ...base, id: `a${n}`, assetTag: `INV-${String(n).padStart(4, "0")}`, qrToken: `demo${String(n).padStart(4, "0")}k7q2m9x4t8w3z6b5`,
  name, category, locationId, serialNumber: null, manufacturer: null, condition,
  assessedAt: condition === "unknown" ? null : t, lifecycle: "active", notes: null, acquiredYear, lifespanYears,
});

export const demoAssets: Asset[] = [
  asset(1, "Sprungkasten, 5-teilig", "Sportgerät", "b04-gr", "fair", 2009, 20),
  asset(2, "Sprossenwand Feld 3", "Sportgerät", "b04-h2", "unknown"),
  asset(3, "Hobelbank", "Werkraum", "b01-werk", "good", 1998, 25),
  asset(4, "Geschirrspüler", "Küche", "b03-kueche", "good", 2021, 12),
  asset(5, "Beamer Deckenmontage", "Technik", "b02-104", "unknown"),
];

export const demoAssetEvents: AssetEvent[] = demoAssets.map((a) => ({
  ...base, id: `ae-${a.id}`, assetId: a.id, type: "created", summary: "Objekt erfasst", actorId: "m-lead", relatedOrderId: null,
}));

const order = (id: string, patch: Partial<WorkOrder> & Pick<WorkOrder, "title" | "locationId">): WorkOrder => ({
  ...base, id, sourceIssueId: null, assetId: null, priority: "normal", status: "open", ownerId: null, dueAt: null,
  blockedReason: null, completionSummary: null, evidencePhotoIds: [], reviewedById: null, cancelReason: null, ...patch,
});

export const demoOrders: WorkOrder[] = [
  order("w1", { title: "Storen klemmt", locationId: "b02-104", priority: "high", status: "assigned", ownerId: "m-care", dueAt: "2026-11-22T16:00:00.000Z" }),
  order("w2", { title: "Leuchtmittel ersetzen", locationId: "b04-g2", status: "open", dueAt: "2026-11-24T09:00:00.000Z" }),
  order("w3", { title: "Abfluss prüfen", locationId: "b03-kueche", assetId: "a4", status: "inProgress", ownerId: "m-lead" }),
];

export const demoIssues: Issue[] = [
  { ...base, id: "i1", locationId: "b01-werk", assetId: null, reporterId: "m-clean", description: "Wasserhahn tropft",
    hazard: false, status: "new", photoIds: [], relatedOrderId: null },
];

/**
 * Schematisches Demo-Areal für die 3D-Bühne: frei komponiert, KEINE amtliche Gebäudegeometrie
 * und keine echten Masse der Schulanlage Roggwil. Einheiten: Meter, x nach Osten, y nach Süden.
 */
export interface SchematicShape {
  poly: [number, number][];
  /** Traufhöhe in Metern; 0 = flache Aussenzone. */
  h: number;
  floors?: number;
  roof?: "flat" | "gable";
  facade?: "plaster" | "wood" | "concrete";
  court?: boolean;
}

const rect = (x: number, y: number, w: number, d: number): [number, number][] => [[x, y], [x + w, y], [x + w, y + d], [x, y + d]];

export const demoSchematic: Record<string, SchematicShape> = {
  b01: { poly: rect(14, 10, 46, 14), h: 11.5, floors: 3, roof: "gable", facade: "plaster" },
  b02: { poly: rect(66, 8, 28, 16), h: 8, floors: 2, roof: "flat", facade: "wood" },
  b03: { poly: rect(8, 38, 24, 14), h: 7.5, floors: 2, roof: "flat", facade: "plaster" },
  b04: { poly: rect(56, 38, 42, 22), h: 9.5, floors: 1, roof: "flat", facade: "concrete" },
  z01: { poly: rect(34, 28, 20, 26), h: 0 },
};
/** Ausdehnung der Demo-Bühne in Metern. */
export const demoSchematicBounds = { w: 108, d: 70 };
/** Umgebung der Demo: Bäume (x, y, Grösse), Wege, Sportplatz, Bänke (x, y, Drehung in Grad). Rein illustrativ. */
export const demoDecor = {
  trees: [[6, 6, 1.1], [6, 22, 0.9], [9, 30, 1], [4, 56, 1.1], [18, 60, 0.95], [38, 60, 1.05], [50, 61, 0.9], [62, 64, 1.1],
    [86, 64, 1], [100, 62, 1.15], [102, 30, 1], [102, 10, 1.1], [62, 30, 0.85], [28, 30, 0.8]] as [number, number, number][],
  paths: [rect(4, 26, 30, 6), rect(60, 26, 16, 6), rect(54, 28, 4, 10)],
  court: rect(78, 27, 22, 9),
  lawns: [rect(2, 54, 52, 12), rect(58, 61, 46, 7)],
  benches: [[38, 36, 0], [44, 36, 0], [50, 36, 0], [38, 46, 90]] as [number, number, number][],
};
/** Wetter für die Demo: Ort Roggwil TG (nur der Ort, keine Gebäudedaten). */
export const DEMO_WEATHER_POINT = { lat: 47.5002, lon: 9.3972, label: "Roggwil TG" };

/** Demo-Kontrollen relativ zum Zeitpunkt der Einrichtung, damit immer etwas fällig ist. */
export function demoControlPlans(now: Date): ControlPlan[] {
  const day = (offset: number) => { const d = new Date(now); d.setDate(d.getDate() + offset); d.setHours(7, 0, 0, 0); return d.toISOString(); };
  const from = (key: string, id: string, locationId: string, due: number, last: number | null): ControlPlan => {
    const tpl = controlTemplates.find((x) => x.key === key)!;
    return {
      ...base, id, name: tpl.name, kind: tpl.kind, locationId, intervalDays: tpl.intervalDays, active: true,
      items: tpl.items.map((it, i) => ({ ...it, id: `${id}-${i + 1}` })), lastRunAt: last === null ? null : day(last), nextDueAt: day(due),
    };
  };
  return [
    from("spielplatz", "k-spiel", "z01", -1, -8),
    from("fluchtwege", "k-flucht", "b04", 0, -7),
    from("feuerloescher", "k-feuer", "b02", 9, -21),
  ];
}

/**
 * Ergänzungen 1.1 (alles fiktiv): Runden, Winterdienst, Zählerstände, Fachfirmen, Verbrauchsmaterial,
 * ein wiederkehrender Auftrag. Zeiten relativ zur Einrichtung, damit «Heute» etwas zeigt.
 */
export function demoExtras(now: Date): { plans: ControlPlan[]; contacts: Contact[]; stock: StockItem[]; movements: StockMovement[]; orders: WorkOrder[] } {
  const at = (dayOffset: number, h: number, m = 0) => { const d = new Date(now); d.setDate(d.getDate() + dayOffset); d.setHours(h, m, 0, 0); return d.toISOString(); };
  const plan = (key: string, id: string, locationId: string, due: string): ControlPlan => {
    const tpl = controlTemplates.find((x) => x.key === key)!;
    return { ...base, id, name: tpl.name, kind: tpl.kind, locationId, intervalDays: tpl.intervalDays, active: true, items: tpl.items.map((it, i) => ({ ...it, id: `${id}-${i + 1}` })), lastRunAt: null, nextDueAt: due };
  };
  const month = now.getMonth();
  const winter = month >= 10 || month <= 2;
  const plans = [
    plan("oeffnung", "k-oeffnung", "site", at(0, 6, 30)),
    plan("schliessung", "k-schliessung", "site", at(0, 17, 0)),
    plan("zaehler", "k-zaehler", "b03", at(4, 7)),
    ...(winter ? [plan("winterdienst", "k-winter", "z01", at(0, 6, 45))] : []),
  ];
  const contact = (id: string, name: string, trade: string, phone: string, locationIds: string[]): Contact =>
    ({ ...base, id, name, trade, phone, email: null, note: "Fiktive Demo-Firma", locationIds, archivedAt: null });
  const contacts = [
    contact("c-heizung", "Haustechnik Beispiel AG", "Heizung und Lüftung", "071 000 00 11", ["b01", "b02", "b03"]),
    contact("c-elektro", "Elektro Muster GmbH", "Elektro", "071 000 00 22", []),
    contact("c-sport", "Sportgeräte Demo AG", "Turngeräte, jährliche Prüfung", "071 000 00 33", ["b04"]),
  ];
  const item = (id: string, name: string, unit: string, quantity: number, minQuantity: number, locationId: string): StockItem =>
    ({ ...base, id, name, unit, quantity, minQuantity, locationId, archivedAt: null });
  const stock = [
    item("s-wc", "WC-Papier", "Rollen", 24, 30, "b04-gr"),
    item("s-led", "Leuchtmittel LED E27", "Stk.", 6, 4, "b04-gr"),
    item("s-salz", "Streusalz", "kg", 120, 100, "b04-gr"),
    item("s-sack", "Abfallsäcke 110 l", "Rollen", 3, 5, "b04-gr"),
  ];
  const movements: StockMovement[] = stock.map((s) => ({ ...base, id: `sm-${s.id}`, itemId: s.id, reason: "count", delta: s.quantity, quantityAfter: s.quantity, orderId: null, actorId: "m-lead" }));
  const nextTuesday = (() => { const d = new Date(now); d.setDate(d.getDate() + ((2 - d.getDay() + 7) % 7)); d.setHours(7, 0, 0, 0); return d.toISOString(); })();
  const orders = [order("w-abfall", { title: "Abfall bereitstellen", locationId: "z01", status: "assigned", ownerId: "m-care", dueAt: nextTuesday, repeat: { unit: "week", every: 1 } })];
  return { plans, contacts, stock, movements, orders };
}

/** Version 1.3: zwei wiederkehrende Arbeiten, wie sie ein Hauswart selbst erfasst (fiktiv). */
export function demoV13(now: Date): ControlPlan[] {
  const at = (dayOffset: number, h: number) => { const d = new Date(now); d.setDate(d.getDate() + dayOffset); d.setHours(h, 0, 0, 0); return d.toISOString(); };
  const tpl = controlTemplates.find((x) => x.key === "spielplatz")!;
  return [
    {
      ...base, id: "w-rasen", name: "Rasen mähen", kind: "work", locationId: "z01", intervalDays: 7, items: [], active: true, lastRunAt: null,
      nextDueAt: toSeason({ unit: "week", seasonFrom: 4, seasonTo: 10 }, new Date(at(3, 7))).toISOString(), schedule: { unit: "week", every: 1, seasonFrom: 4, seasonTo: 10 }, estimateMinutes: 90, ownerId: "m-care", assetId: null, pausedUntil: null,
    },
    {
      ...base, id: "w-spielplatz-wartung", name: "Wartung Spielplatz", kind: "playground", locationId: "z01", intervalDays: 91,
      items: [...tpl.items, { text: "Schrauben und Verbindungen nachgezogen" }, { text: "Holzteile geschliffen, wo nötig" }].map((it, i) => ({ ...it, id: `w-spw-${i + 1}` })),
      active: true, lastRunAt: null, nextDueAt: at(9, 8), schedule: { unit: "month", every: 3 }, estimateMinutes: 180, ownerId: null, assetId: null, pausedUntil: null,
    },
  ];
}
