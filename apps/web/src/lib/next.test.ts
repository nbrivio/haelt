import { describe, expect, it } from "vitest";
import type { WorkOrder } from "@a-real/domain";
import { primaryAction, workRank } from "./next";

const o = (p: Partial<WorkOrder>): WorkOrder => ({ id: "x", title: "x", locationId: "l", assetId: null, priority: "normal", status: "open", ownerId: null, dueAt: null, ...p } as WorkOrder);

describe("primaryAction", () => {
  it("wählt den Schritt, der am weitesten bringt", () => {
    expect(primaryAction(["block", "submit", "complete", "cancel"], o({}))).toBe("complete");
    expect(primaryAction(["assign", "start"], o({}))).toBe("start");
    expect(primaryAction(["reopen"], o({}))).toBeNull();
  });
  it("schliesst kritische Aufträge nie direkt ab", () => {
    expect(primaryAction(["submit", "complete"], o({ priority: "critical" }))).toBe("submit");
  });
});

describe("workRank", () => {
  const now = new Date("2026-11-25T06:00:00Z");
  it("kritisch vor überfällig vor meinem vor dem Rest", () => {
    const crit = o({ priority: "critical" });
    const late = o({ dueAt: "2026-11-24T09:00:00Z" });
    const mine = o({ ownerId: "me" });
    const other = o({ ownerId: "you" });
    const sorted = [other, mine, late, crit].sort((a, b) => workRank(a, "me", now) - workRank(b, "me", now));
    expect(sorted).toEqual([crit, late, mine, other]);
  });
});
