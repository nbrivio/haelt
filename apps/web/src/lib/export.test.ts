import { describe, expect, it } from "vitest";
import type { ControlPlan, ControlRun, Location, Member, OrderEvent, WorkOrder } from "@a-real/domain";
import { buildReport, type ExportData } from "./export";
import { toCsv, toXlsx, zip } from "./xlsx";

const base = { orgId: "o", createdAt: "2026-11-01T08:00:00.000Z", updatedAt: "2026-11-01T08:00:00.000Z", version: 0 };
const locations = [
  { ...base, id: "site", parentId: null, type: "site", name: "Areal", code: "ROG" },
  { ...base, id: "b01", parentId: "site", type: "building", name: "Altes Schulhaus", code: "B01" },
  { ...base, id: "r1", parentId: "b01", type: "room", name: "Zimmer 1", code: "B01-101" },
  { ...base, id: "z01", parentId: "site", type: "zone", name: "Aussenbereich", code: "Z01" },
] as unknown as Location[];
const members = [{ id: "m1", displayName: "A. Brunner", role: "caretaker", active: true }] as unknown as Member[];
const order = (p: Partial<WorkOrder>): WorkOrder => ({ ...base, id: "o1", sourceIssueId: null, locationId: "r1", assetId: null, title: "Storen", priority: "normal", status: "open", ownerId: "m1", dueAt: null, blockedReason: null, completionSummary: null, evidencePhotoIds: [], reviewedById: null, cancelReason: null, ...p });
const plan: ControlPlan = { ...base, id: "p1", name: "Rasen mähen", kind: "work", locationId: "z01", intervalDays: 7, items: [], active: true, lastRunAt: null, nextDueAt: "2026-12-07T06:00:00.000Z", schedule: { unit: "week", every: 1 }, estimateMinutes: 60, ownerId: null, assetId: null, pausedUntil: null };
const run: ControlRun = { ...base, id: "r", planId: "p1", locationId: "z01", actorId: "m1", finishedAt: "2026-11-20T09:00:00.000Z", results: [], defectOrderIds: [], note: "vordere Wiese", minutes: 75 } as ControlRun;
const events = [{ ...base, id: "e", orderId: "o2", action: "complete", fromStatus: "inProgress", toStatus: "completed", actorId: "m1", note: null, createdAt: "2026-11-15T10:00:00.000Z" }] as OrderEvent[];
const data: ExportData = { orders: [order({}), order({ id: "o2", status: "completed", title: "Leuchte", evidencePhotoIds: ["f"] }), order({ id: "o3", locationId: "z01", title: "Zaun" })], events, plans: [plan], runs: [run], locations, members, assets: [] };
const nov = { from: new Date(2026, 10, 1), to: new Date(2026, 11, 1), place: null, person: null, status: "all" as const };

describe("Export", () => {
  it("Erledigte Arbeiten: Aufträge und wiederkehrende Arbeit, mit Aufwand und Total", () => {
    const r = buildReport("erledigt", data, nov);
    expect(r.sheet.rows.map((x) => x[1])).toEqual(["Leuchte", "Rasen mähen"]);
    expect(r.sheet.rows[1]![6]).toBe(75);
    expect(r.sheet.totals![6]).toBe(75);
  });
  it("Filter Ort schliesst Räume im Gebäude ein", () => {
    const r = buildReport("auftraege", data, { ...nov, place: "b01" });
    expect(r.sheet.rows.map((x) => x[0]).sort()).toEqual(["Leuchte", "Storen"]);
    expect(buildReport("auftraege", data, { ...nov, status: "open" }).sheet.rows.map((x) => x[0]).sort()).toEqual(["Storen", "Zaun"]);
  });
  it("Jahresplan: 12 Monate, Stunden aus Aufwand", () => {
    const r = buildReport("jahresplan", data, { ...nov, from: new Date(2026, 11, 1), to: new Date(2027, 0, 1) });
    expect(r.sheet.columns).toHaveLength(19);
    expect(r.sheet.rows[0]![17]).toBeGreaterThanOrEqual(52);
  });
});

describe("Excel", () => {
  it("ist ein gültiges ZIP mit Arbeitsmappe, Datum als Zahl, Link als Beziehung", async () => {
    const blob = toXlsx([{ name: "A/B", columns: [{ label: "Was" }, { label: "Wann", format: "datetime" }, { label: "Link" }], rows: [["x & y", new Date(2026, 0, 1, 12), { text: "Öffnen", href: "https://x.ch/?a=1&b=2" }]] }], { title: "T" });
    const text = new TextDecoder().decode(new Uint8Array(await blob.arrayBuffer()));
    expect(text.startsWith("PK")).toBe(true);
    expect(text).toContain('<sheet name="A B"');
    expect(text).toContain("x &amp; y");
    expect(text).toContain("<v>46023.5</v>");
    expect(text).toContain('Target="https://x.ch/?a=1&amp;b=2"');
  });
  it("CSV mit BOM und Semikolon", async () => {
    const bytes = new Uint8Array(await toCsv({ name: "x", columns: [{ label: "A" }, { label: "B" }], rows: [["a;b", 1]] }).arrayBuffer());
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const t = new TextDecoder().decode(bytes);
    expect(t).toContain('"a;b";1');
  });
  it("ZIP: Einträge und Verzeichnis stimmen", () => {
    const z = zip([["a.txt", new TextEncoder().encode("hallo")]]);
    const v = new DataView(z.buffer);
    expect(v.getUint32(z.length - 22, true)).toBe(0x06054b50);
    expect(v.getUint16(z.length - 22 + 10, true)).toBe(1);
  });
});
