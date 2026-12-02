import { describe, expect, it } from "vitest";
import type { ControlPlan, Location, Member, WorkOrder } from "@a-real/domain";
import { buildOpen } from "./open";

const base = { orgId: "o", createdAt: "2026-11-01T08:00:00.000Z", updatedAt: "2026-11-01T08:00:00.000Z", version: 0 };
const locations = [
  { ...base, id: "site", parentId: null, type: "site", name: "Areal", code: "ROG" },
  { ...base, id: "b01", parentId: "site", type: "building", name: "Altes Schulhaus", code: "B01" },
  { ...base, id: "r1", parentId: "b01", type: "room", name: "Zimmer 1", code: "B01-101" },
] as unknown as Location[];
const me = { id: "m1", displayName: "A. Brunner", role: "caretaker", active: true } as unknown as Member;
const cleaner = { id: "m2", displayName: "S. Meier", role: "cleaning", active: true } as unknown as Member;
const now = new Date(2026, 11, 2, 9, 0); // Mittwoch
const at = (days: number, h = 8) => { const d = new Date(now); d.setDate(d.getDate() + days); d.setHours(h, 0, 0, 0); return d.toISOString(); };
const order = (p: Partial<WorkOrder>): WorkOrder => ({ ...base, id: "o1", sourceIssueId: null, locationId: "r1", assetId: null, title: "Storen", priority: "normal", status: "assigned", ownerId: "m1", dueAt: null, blockedReason: null, completionSummary: null, evidencePhotoIds: [], reviewedById: null, cancelReason: null, ...p });
const plan = (p: Partial<ControlPlan>): ControlPlan => ({ ...base, id: "p1", name: "Rasen mähen", kind: "work", locationId: "b01", intervalDays: 7, items: [], active: true, lastRunAt: null, nextDueAt: at(0), schedule: { unit: "week", every: 1 }, estimateMinutes: 60, ownerId: null, assetId: null, pausedUntil: null, ...p });

describe("Offen", () => {
  it("gruppiert nach Zeit: Gefahr sofort, überfällig, heute, diese Woche, später", () => {
    const list = buildOpen({ orders: [order({ id: "a", dueAt: at(-2) }), order({ id: "b", dueAt: at(0, 15) }), order({ id: "c", dueAt: at(2) }), order({ id: "d", dueAt: at(12) }), order({ id: "e", priority: "critical", dueAt: at(5) })], issues: [], plans: [], locations, members: [me] }, me, now);
    expect(list.map((e) => `${e.id}:${e.group}`)).toEqual(["e:now", "a:overdue", "b:today", "c:week", "d:later"]);
  });
  it("Gefahr nie in einem Tipp erledigen; eigene Arbeit schon", () => {
    const list = buildOpen({ orders: [order({ id: "a", status: "inProgress" }), order({ id: "e", priority: "critical" })], issues: [], plans: [], locations, members: [me] }, me, now);
    expect(list.find((e) => e.id === "e")!.quick).toBeNull();
    expect(list.find((e) => e.id === "a")!.quick).toEqual({ kind: "order", steps: ["complete"] });
  });
  it("Wiederkehrend: ohne Checkliste in einem Tipp, ausgesetzt nicht sichtbar, Checkliste öffnet", () => {
    const list = buildOpen({ orders: [], issues: [], plans: [plan({}), plan({ id: "p2", pausedUntil: at(10) }), plan({ id: "p3", items: [{ id: "i", text: "Zaun dicht" }], kind: "playground" })], locations, members: [me] }, me, now);
    expect(list.map((e) => e.id)).toEqual(["p1", "p3"]);
    expect(list[0]!.quick).toEqual({ kind: "plan" });
    expect(list[1]!.quick).toBeNull();
  });
  it("Reinigung sieht nur eigene Aufträge und keine Kontrollen", () => {
    const list = buildOpen({ orders: [order({ id: "a" }), order({ id: "b", ownerId: "m2" })], issues: [], plans: [plan({})], locations, members: [me, cleaner] }, cleaner, now);
    expect(list.map((e) => e.id)).toEqual(["b"]);
  });
});
