import { describe, expect, it } from "vitest";
import { checkResults, controlTemplates, dueState, intervalLabel, nextDue } from "./controls";

const plan = { items: [{ id: "a", text: "Punkt A" }, { id: "b", text: "Punkt B" }] };

describe("Kontrolle prüfen", () => {
  it("Abschliessen geht jederzeit: Unbeantwortetes bleibt offen (ADR 0025)", () => {
    expect(checkResults(plan, [{ itemId: "a", result: "ok", note: null }])).toEqual({ ok: true });
    expect(checkResults(plan, [])).toEqual({ ok: true });
  });
  it("verlangt eine Beschreibung bei Mangel", () => {
    expect(checkResults(plan, [{ itemId: "a", result: "defect", note: " " }, { itemId: "b", result: "na", note: null }])).toEqual({ ok: false, error: "defectNote", itemId: "a" });
  });
  it("lehnt fremde Punkte ab und akzeptiert vollständige Durchgänge", () => {
    expect(checkResults(plan, [{ itemId: "x", result: "ok", note: null }]).ok).toBe(false);
    expect(checkResults(plan, [{ itemId: "a", result: "ok", note: null }, { itemId: "b", result: "defect", note: "Kette lose" }])).toEqual({ ok: true });
  });
});

describe("Fälligkeit", () => {
  const now = new Date(2026, 10, 25, 10, 0);
  it("rechnet das Intervall ab Abschluss und setzt 07:00", () => {
    const d = new Date(nextDue(now, 7));
    expect([d.getDate(), d.getHours()]).toEqual([2, 7]);
  });
  it("unterscheidet überfällig, heute, bald, später", () => {
    expect(dueState(new Date(2026, 10, 24, 7).toISOString(), now)).toBe("overdue");
    expect(dueState(new Date(2026, 10, 25, 7).toISOString(), now)).toBe("today");
    expect(dueState(new Date(2026, 10, 27, 7).toISOString(), now)).toBe("soon");
    expect(dueState(new Date(2026, 11, 10, 7).toISOString(), now)).toBe("later");
  });
  it("benennt Intervalle in Berufssprache", () => {
    expect(intervalLabel(7)).toBe("wöchentlich");
    expect(intervalLabel(5)).toBe("alle 5 Tage");
  });
  it("Vorlagen haben Punkte und sinnvolle Intervalle", () => {
    for (const t of controlTemplates) { expect(t.items.length).toBeGreaterThan(2); expect(t.intervalDays).toBeGreaterThan(0); }
  });
});
