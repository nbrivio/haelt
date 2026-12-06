import { describe, expect, it } from "vitest";
import { checkResults, controlTemplates, DUTY_GROUPS, dutyCoverage, dueState, intervalLabel, nextDue, plannedRuns, type ControlPlan } from "./controls";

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
  it("Pflichten: jede hat Grundlage und Gruppe, Schlüssel sind eindeutig", () => {
    const keys = controlTemplates.map((t) => t.key);
    expect(new Set(keys).size).toBe(keys.length);
    const duties = controlTemplates.filter((t) => t.duty);
    expect(duties.length).toBeGreaterThanOrEqual(10);
    for (const t of duties) { expect(DUTY_GROUPS).toContain(t.duty!.group); expect(t.duty!.basis.length).toBeGreaterThan(8); expect(t.duty!.why.length).toBeGreaterThan(20); }
    for (const g of DUTY_GROUPS) expect(duties.some((t) => t.duty!.group === g)).toBe(true);
  });
  it("erkennt eingerichtete Pflichten am Namen, auch mit Zusatz, und nur laufende", () => {
    const cov = dutyCoverage([
      { name: "Spielplatz-Sichtkontrolle Kindergarten", active: true },
      { name: "Feuerlöscher: Wartung durch Fachfirma", active: true },
      { name: "Notbeleuchtung: Funktionsprüfung", active: false },
      { name: "Rasen mähen", active: true },
    ]);
    const by = (k: string) => cov.find((c) => c.template.key === k)!.plans.length;
    expect(by("spielplatz")).toBe(1);
    expect(by("feuerloescher-wartung")).toBe(1);
    expect(by("feuerloescher")).toBe(0);
    expect(by("notlicht")).toBe(0);
    expect(by("spielplatz-operativ")).toBe(0);
  });
  it("Vorlagen haben Punkte und sinnvolle Intervalle", () => {
    for (const t of controlTemplates) { expect(t.items.length).toBeGreaterThan(2); expect(t.intervalDays).toBeGreaterThan(0); }
  });
});

describe("Soll der wiederkehrenden Arbeit", () => {
  const plan = (schedule: ControlPlan["schedule"], kind: ControlPlan["kind"] = "work") => ({
    createdAt: new Date(2026, 9, 20, 9).toISOString(), nextDueAt: new Date(2026, 11, 7, 7).toISOString(), schedule, intervalDays: 7, pausedUntil: null, active: true, kind,
  });
  const nov = [new Date(2026, 10, 1), new Date(2026, 11, 1)] as const;
  it("wöchentlich am Wochentag der Fälligkeit", () => expect(plannedRuns(plan({ unit: "week", every: 1 }), ...nov)).toBe(5));
  it("täglich nur werktags", () => expect(plannedRuns(plan({ unit: "day", every: 1, workdays: true }), ...nov)).toBe(21));
  it("Winterdienst nach Bedarf, ohne Soll", () => expect(plannedRuns(plan({ unit: "day", every: 1 }, "winter"), ...nov)).toBe(0));
  it("vor der Erfassung nichts", () => expect(plannedRuns(plan({ unit: "week", every: 1 }), new Date(2026, 8, 1), new Date(2026, 9, 1))).toBe(0));
});
