import type { Asset, AssetEvent, Issue, Location, Member, Organization, WorkOrder } from "@haelt/domain";

/**
 * Demo-Mandant. Die fünf Bereiche entsprechen der öffentlichen Infrastruktur-Seite der Schule;
 * Räume, Objekte, Personen und Aufträge sind FIKTIV und in der Oberfläche als Demo gekennzeichnet.
 */
export const DEMO_ORG_ID = "demo-roggwil";
const t = "2026-11-24T06:00:00.000Z";
const base = { orgId: DEMO_ORG_ID, createdAt: t, updatedAt: t, version: 0 };

export const demoOrg: Organization = {
  id: DEMO_ORG_ID, createdAt: t, updatedAt: t, version: 0,
  name: "Primarschule Roggwil (Demo)", locale: "de-CH", timezone: "Europe/Zurich", isDemo: true,
};

export const demoMembers: Member[] = [
  { ...base, id: "m-lead", displayName: "M. Keller", role: "lead", active: true },
  { ...base, id: "m-care", displayName: "A. Brunner", role: "caretaker", active: true },
  { ...base, id: "m-clean", displayName: "S. Meier", role: "cleaning", active: true },
];

const loc = (id: string, parentId: string | null, type: Location["type"], code: string, name: string): Location =>
  ({ ...base, id, parentId, type, code, name, archivedAt: null });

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

const asset = (n: number, name: string, category: string, locationId: string, condition: Asset["condition"]): Asset => ({
  ...base, id: `a${n}`, assetTag: `HT-${String(n).padStart(6, "0")}`, qrToken: `demo${String(n).padStart(4, "0")}k7q2m9x4t8w3z6b5`,
  name, category, locationId, serialNumber: null, manufacturer: null, condition,
  assessedAt: condition === "unknown" ? null : t, lifecycle: "active", notes: null,
});

export const demoAssets: Asset[] = [
  asset(1, "Sprungkasten, 5-teilig", "Sportgerät", "b04-gr", "fair"),
  asset(2, "Sprossenwand Feld 3", "Sportgerät", "b04-h2", "unknown"),
  asset(3, "Hobelbank", "Werkraum", "b01-werk", "good"),
  asset(4, "Geschirrspüler", "Küche", "b03-kueche", "good"),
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
