import { describe, expect, it } from "vitest";
import { monthReport, monthTrend, type ReportInput } from "./report";
import type { OrderEvent, WorkOrder } from "./schemas";

const base = { orgId: "o", version: 0 };
const order = (id: string, createdAt: string, patch: Partial<WorkOrder> = {}): WorkOrder => ({ ...base, id, createdAt, updatedAt: createdAt, sourceIssueId: null, locationId: "r1", assetId: null, title: id, priority: "normal", status: "open", ownerId: null, dueAt: null, blockedReason: null, completionSummary: null, evidencePhotoIds: [], reviewedById: null, cancelReason: null, ...patch });
const ev = (orderId: string, toStatus: OrderEvent["toStatus"], createdAt: string): OrderEvent => ({ ...base, id: `${orderId}-${toStatus}-${createdAt}`, orderId, action: "x", fromStatus: null, toStatus, actorId: "m", note: null, createdAt, updatedAt: createdAt });
const empty: ReportInput = { orders: [], events: [], issues: [], locations: [], assets: [], plans: [], runs: [], stock: [], movements: [] };

describe("Monat", () => {
  it("zählt Erledigtes im Monat und den Stand am Monatsende aus dem Verlauf", () => {
    const input: ReportInput = {
      ...empty,
      orders: [order("a", "2026-11-03T08:00:00Z", { status: "completed" }), order("b", "2026-11-20T08:00:00Z", { status: "completed", dueAt: "2026-11-25T16:00:00Z" }), order("c", "2026-12-02T08:00:00Z")],
      events: [ev("a", "open", "2026-11-03T08:00:00Z"), ev("a", "completed", "2026-11-05T08:00:00Z"), ev("b", "open", "2026-11-20T08:00:00Z"), ev("b", "completed", "2026-12-01T08:00:00Z")],
    };
    const r = monthReport(input, "2026-11", new Date("2026-12-02T12:00:00Z"));
    expect(r.label).toBe("November 2026");
    expect(r.orders).toMatchObject({ created: 2, completed: 1, avgDays: 2, openAtEnd: 1, overdueAtEnd: 1 });
  });

  it("führt den Verlauf Tag für Tag und endet beim Stand am Monatsende", () => {
    const input: ReportInput = {
      ...empty,
      orders: [order("a", "2026-11-03T08:00:00Z", { status: "completed" }), order("b", "2026-11-20T08:00:00Z", { status: "completed", dueAt: "2026-11-25T16:00:00Z" }), order("c", "2026-12-02T08:00:00Z")],
      events: [ev("a", "open", "2026-11-03T08:00:00Z"), ev("a", "completed", "2026-11-05T08:00:00Z"), ev("b", "open", "2026-11-20T08:00:00Z"), ev("b", "completed", "2026-12-01T08:00:00Z")],
    };
    const r = monthReport(input, "2026-11", new Date("2026-12-02T12:00:00Z"));
    expect(r.days).toHaveLength(30);
    const d = (n: number) => r.days[n - 1]!;
    expect(d(2)).toMatchObject({ created: 0, open: 0 });
    expect(d(3)).toMatchObject({ created: 1, completed: 0, open: 1, overdue: 0 });
    expect(d(5)).toMatchObject({ completed: 1, open: 0 });
    expect(d(20)).toMatchObject({ created: 1, open: 1, overdue: 0 });
    expect(d(26)).toMatchObject({ open: 1, overdue: 1 });
    expect(d(30).open).toBe(r.orders.openAtEnd);
    expect(r.days.reduce((n, x) => n + x.created, 0)).toBe(r.orders.created);
    expect(r.days.reduce((n, x) => n + x.completed, 0)).toBe(r.orders.completed);
  });

  it("lässt Tage nach heute leer", () => {
    const input: ReportInput = { ...empty, orders: [order("c", "2026-12-02T08:00:00Z")], events: [ev("c", "open", "2026-12-02T08:00:00Z")] };
    const r = monthReport(input, "2026-12", new Date("2026-12-05T12:00:00Z"));
    expect(r.days).toHaveLength(31);
    expect(r.days[4]).toMatchObject({ future: false, open: 1 });
    expect(r.days[5]).toMatchObject({ future: true, open: null, overdue: null });
    expect(r.days[4]!.open).toBe(r.orders.openAtEnd);
  });

  it("vergleicht die letzten Monate mit denselben Zahlen wie der Monat", () => {
    const input: ReportInput = {
      ...empty,
      orders: [order("a", "2026-11-03T08:00:00Z", { status: "completed" }), order("c", "2026-12-02T08:00:00Z")],
      events: [ev("a", "open", "2026-11-03T08:00:00Z"), ev("a", "completed", "2026-11-05T08:00:00Z"), ev("c", "open", "2026-12-02T08:00:00Z")],
    };
    const now = new Date("2026-12-05T12:00:00Z");
    const t = monthTrend(input, "2026-12", 3, now);
    expect(t.map((x) => x.month)).toEqual(["2026-10", "2026-11", "2026-12"]);
    expect(t.map((x) => x.completed)).toEqual([0, 1, 0]);
    expect(t.map((x) => x.open)).toEqual([0, 0, 1]);
    expect(t[2]).toMatchObject({ current: true, label: "Dez.", created: 1 });
  });
});
