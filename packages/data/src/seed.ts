import { composePlan, rect, type SchematicPlan, type SchematicShape } from "./plan";
import { controlTemplates, toSeason, type ControlPlan } from "@a-real/domain";
import type { AreaEvent, ControlRun, OrderEvent, Asset, AssetEvent, Contact, Issue, Location, Member, Organization, StockItem, StockMovement, WorkOrder } from "@a-real/domain";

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
  b01: ["Altbau"], b02: ["Neubau", "Würfel"], b03: ["Kindergarten", "Verwaltung"], b04: ["Turnhalle", "TH", "Sporthalle"], z01: ["Wiese"],
  z02: ["Pausenhof"], z03: ["Basketball", "Hartplatz"], z04: ["Sandkasten", "Spielplatz"], z05: ["Hof"], z06: ["Parkplatz"],
  "b01-werk": ["Werken"], "b02-104": ["3. Klasse"], "b03-kueche": ["Küche"], "b04-gr": ["GR"], "b04-g2": ["Garderobe Mädchen"],
};

const loc = (id: string, parentId: string | null, type: Location["type"], code: string, name: string): Location =>
  ({ ...base, id, parentId, type, code, name, archivedAt: null, egid: null, point: null, addresses: [], geoSource: null, geoRetrievedAt: null, aliases: demoAliases[id] ?? [] });

/** Version 1.4: Orte nach Luftbild (Pausenplatz, Allwetterplatz mit Basketball, Spielplatz mit Sandkasten, Innenhof, Parkplätze). */
export const demoV14Locations: Location[] = [
  loc("z02", "site", "zone", "Z02", "Pausenplatz"),
  loc("z03", "site", "zone", "Z03", "Allwetterplatz"),
  loc("z04", "site", "zone", "Z04", "Spielplatz & Sandkasten"),
  loc("z05", "site", "zone", "Z05", "Innenhof"),
  loc("z06", "site", "zone", "Z06", "Parkplätze"),
];

export const demoLocations: Location[] = [
  { ...loc("site", null, "site", "ROG", "Schulanlage Roggwil"), addresses: ["St. Gallerstrasse 58, 9325 Roggwil TG"], point: { lat: 47.5014, lon: 9.39703 }, geoSource: "manual", geoRetrievedAt: t },
  loc("b01", "site", "building", "B01", "Altes Schulhaus"),
  loc("b02", "site", "building", "B02", "Neues Schulhaus"),
  loc("b03", "site", "building", "B03", "Kindergarten & Verwaltung"),
  loc("b04", "site", "building", "B04", "Dreifachturnhalle"),
  loc("z01", "site", "zone", "Z01", "Aussenbereich"),
  ...demoV14Locations,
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
 * Schematischer Plan der Schulanlage Roggwil für Bühne und Plan: nach Luftbild abgeschätzt, KEINE amtliche Geometrie.
 * Planachsen folgen der St. Gallerstrasse (x Richtung Nordost, y Richtung Südost), Nord liegt 46° rechts von Plan-oben.
 * Die Sporthalle jenseits des Salbachs rückt per Planbruch heran (ADR 0028). Der lange Bau im Norden gehört nicht zur Anlage: Kulisse.
 */
export type { SchematicShape } from "./plan";

export const demoPlan: SchematicPlan = composePlan({
  north: 46,
  shapes: {
    b01: { poly: rect(68, 49, 16, 24), h: 13, floors: 3, roof: "gable", facade: "plaster" },
    b02: { poly: rect(35, 24, 15, 15), h: 8, floors: 2, roof: "flat", facade: "concrete" },
    "b02-trakt": { of: "b02", poly: rect(44, 39, 8, 10), h: 4, floors: 1, roof: "flat", facade: "concrete" },
    "b02-ost": { of: "b02", poly: rect(42, 49, 15, 15), h: 8, floors: 2, roof: "flat", facade: "concrete" },
    b03: { poly: rect(19, 97, 15, 12), h: 10, floors: 2, roof: "gable", facade: "plaster" },
    b04: { poly: rect(-10, -47, 46, 28), h: 10, floors: 1, roof: "flat", facade: "concrete" },
    z01: { poly: rect(8, 62, 22, 12), h: 0, surface: "lawn" },
    z02: { poly: rect(58, 29, 24, 17), h: 0, surface: "plaza" },
    z03: { poly: rect(7, 20, 22, 40), h: 0, surface: "court" },
    z04: { poly: rect(31, 64, 10, 11), h: 0, surface: "sand" },
    z05: { poly: rect(34, 40, 9, 8), h: 0, surface: "yard" },
    z06: { poly: rect(45, 67, 14, 8), h: 0, surface: "parking" },
    "nachbar-nord": { context: true, poly: rect(54, 14, 30, 10), h: 9, floors: 2, roof: "gable", facade: "plaster" },
    strasse: { context: true, poly: rect(-4, 78, 94, 7), h: 0, surface: "road" },
  },
  decor: {
    trees: [[2, 8, 1.1], [1, 18, 1], [3, 30, 1.15], [1, 42, 0.95], [3, 54, 1.1], [33, 30, 0.85], [38, 44, 0.8], [60, 64, 0.9], [62, 52, 0.8],
      [86, 46, 1], [88, 60, 0.9], [12, 76, 0.9], [26, 76, 0.85], [14, 104, 1], [38, 104, 0.9], [40, -40, 1], [40, -26, 1.1], [-14, -30, 1]],
    paths: [rect(58, 47, 9, 31), rect(30, 40, 4, 22), rect(50, 24, 8, 6)],
    benches: [[62, 33, 0], [68, 33, 0], [74, 33, 0], [62, 42, 90]],
  },
});
export const demoSchematic: Record<string, SchematicShape> = demoPlan.shapes;
/** Ausdehnung der Demo-Bühne in Metern, mit Nordrichtung und Planbrüchen. */
export const demoSchematicBounds = { w: demoPlan.w, d: demoPlan.d, north: demoPlan.north, breaks: demoPlan.breaks };
export const demoDecor = demoPlan.decor;
/** Adresse und Lage der Schulanlage (amtliches Adressverzeichnis, St. Gallerstrasse 58). */
export const DEMO_SITE_ADDRESS = "St. Gallerstrasse 58, 9325 Roggwil TG";
export const DEMO_SITE_POINT = { lat: 47.5014, lon: 9.39703 };
/** Wetter für die Demo: Ort Roggwil TG (nur der Ort, keine Gebäudedaten). */
export const DEMO_WEATHER_POINT = { lat: 47.5014, lon: 9.39703, label: "Roggwil TG" };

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
    from("spielplatz", "k-spiel", "z04", -1, -8),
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
  const contact = (id: string, name: string, trade: string, phone: string, locationIds: string[], person: string | null = null): Contact =>
    ({ ...base, id, name, trade, person, phone, email: null, note: "Fiktive Demo-Firma", locationIds, archivedAt: null });
  const contacts = [
    contact("c-heizung", "Haustechnik Beispiel AG", "Heizung und Lüftung", "071 000 00 11", ["b01", "b02", "b03"], "Reto Beispiel"),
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
      ...base, id: "w-spielplatz-wartung", name: "Wartung Spielplatz", kind: "playground", locationId: "z04", intervalDays: 91,
      items: [...tpl.items, { text: "Schrauben und Verbindungen nachgezogen" }, { text: "Holzteile geschliffen, wo nötig" }].map((it, i) => ({ ...it, id: `w-spw-${i + 1}` })),
      active: true, lastRunAt: null, nextDueAt: at(9, 8), schedule: { unit: "month", every: 3 }, estimateMinutes: 180, ownerId: null, assetId: null, pausedUntil: null,
    },
  ];
}

/**
 * Version 1.4 (ADR 0029): etwas Erledigtes der letzten Tage, damit «Erledigt» und «heute erledigt» in der Demo etwas zeigen.
 * Fiktiv; Zeiten relativ zur Einrichtung.
 */
export function demoHistory(now: Date): { orders: WorkOrder[]; runs: ControlRun[]; events: OrderEvent[] } {
  const at = (dayOffset: number, h: number, m = 0) => { const d = new Date(now); d.setDate(d.getDate() + dayOffset); d.setHours(h, m, 0, 0); return d.toISOString(); };
  const done = (id: string, title: string, locationId: string, ownerId: string, when: string): WorkOrder => ({
    ...base, id, createdAt: when, updatedAt: when, version: 3, title, locationId, sourceIssueId: null, assetId: null, priority: "normal", status: "completed", ownerId, dueAt: null,
    blockedReason: null, completionSummary: "Erledigt", evidencePhotoIds: [], reviewedById: null, cancelReason: null,
  });
  const run = (id: string, planId: string, locationId: string, actorId: string, when: string, minutes: number): ControlRun => ({
    ...base, id, createdAt: when, updatedAt: when, planId, locationId, actorId, finishedAt: when, results: [], defectOrderIds: [], note: null, minutes,
  });
  const orders = [
      done("h-tuer", "Türschliesser nachgestellt", "b02", "m-care", at(-1, 10, 20)),
      done("h-laub", "Laub vom Pausenplatz entfernt", "z02", "m-care", at(-1, 14, 5)),
      done("h-abfluss", "Abfluss Werkraum gereinigt", "b01-werk", "m-care2", at(-2, 9, 40)),
  ];
  // Verlauf, damit die Auswertung die Abschlüsse zählt
  const events: OrderEvent[] = orders.flatMap((o) => [
    { ...base, id: `${o.id}-e1`, createdAt: o.createdAt, updatedAt: o.createdAt, orderId: o.id, action: "start", fromStatus: "assigned" as const, toStatus: "inProgress" as const, actorId: o.ownerId!, note: null },
    { ...base, id: `${o.id}-e2`, createdAt: o.updatedAt, updatedAt: o.updatedAt, orderId: o.id, action: "complete", fromStatus: "inProgress" as const, toStatus: "completed" as const, actorId: o.ownerId!, note: "Erledigt" },
  ]);
  return {
    orders, events,
    runs: [
      run("h-r1", "k-oeffnung", "site", "m-care", at(-1, 6, 35), 20),
      run("h-r2", "k-schliessung", "site", "m-care2", at(-1, 17, 10), 15),
    ],
  };
}

/**
 * Version 1.7 (ADR 0033): Anlässe der nächsten Tage, fiktiv. Training, Elternabend, Turnier, Weihnachtssingen.
 */
export function demoEvents(now: Date): AreaEvent[] {
  const at = (dayOffset: number, h: number, m = 0) => { const d = new Date(now); d.setDate(d.getDate() + dayOffset); d.setHours(h, m, 0, 0); return d.toISOString(); };
  const ev = (id: string, title: string, kind: AreaEvent["kind"], locationId: string, start: string, end: string, organizer: string | null, note: string | null): AreaEvent => ({
    ...base, id, createdAt: now.toISOString(), updatedAt: now.toISOString(), title, kind, locationId, startsAt: start, endsAt: end, organizer, note, cancelledAt: null,
  });
  return [
    ev("a-training", "Training Unihockey", "rental", "b04", at(0, 19), at(0, 21), "STV Roggwil", "Halle 1 und 2, Garderoben Ost"),
    ev("a-eltern", "Elternabend 3. Klasse", "school", "b02", at(1, 19, 30), at(1, 21), "Klasse 3b", "30 Stühle, Beamer"),
    ev("a-turnier", "Unihockey-Turnier", "rental", "b04", at(2, 8), at(2, 17), "UHC Roggwil", "Schlüssel am Freitag übergeben, Kontrolle danach"),
    ev("a-singen", "Weihnachtssingen", "school", "z02", at(6, 17), at(6, 18), "Schule Roggwil", "Licht auf dem Pausenplatz, Weg streuen"),
  ];
}
