import { describe, expect, it } from "vitest";
import { monthReport, type ReportInput } from "./report";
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
});
