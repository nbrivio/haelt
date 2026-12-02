import { describe, expect, it } from "vitest";
import { nextRepeatDue, stockState } from "./operations";
import { valueHint } from "./controls";
import { idsFor } from "./engine";

describe("Wiederholen", () => {
  it("wöchentlich: gleicher Wochentag und gleiche Uhrzeit, nach Ferien der nächste Termin in der Zukunft", () => {
    expect(nextRepeatDue({ unit: "week", every: 1 }, "2026-12-01T06:00:00.000Z", new Date("2026-12-01T09:00:00.000Z"))).toBe("2026-12-08T06:00:00.000Z");
    expect(nextRepeatDue({ unit: "week", every: 1 }, "2026-12-01T06:00:00.000Z", new Date("2027-01-05T09:00:00.000Z"))).toBe("2027-01-12T06:00:00.000Z");
  });
  it("monatlich: am 31. wird es der letzte Tag des Monats", () => {
    expect(nextRepeatDue({ unit: "month", every: 1 }, "2027-01-31T08:00:00.000Z", new Date("2027-01-31T10:00:00.000Z")).slice(0, 10)).toBe("2027-02-28");
  });
});

describe("Zählerstände", () => {
  const item = { type: "number" as const, unit: "kWh" };
  it("warnt bei kleinerem Wert und bei einem Sprung, nie beim ersten Wert", () => {
    expect(valueHint(item, 900, 1000, "meter")).toMatch(/Kleiner/);
    expect(valueHint(item, 5000, 1000, "meter")).toMatch(/dreimal/);
    expect(valueHint(item, 1100, 1000, "meter")).toBeNull();
    expect(valueHint(item, 1100, null, "meter")).toBeNull();
  });
});

describe("Lager und Kennungen", () => {
  it("Zustand des Materials", () => {
    expect(stockState({ quantity: 10, minQuantity: 5 })).toBe("ok");
    expect(stockState({ quantity: 5, minQuantity: 5 })).toBe("low");
    expect(stockState({ quantity: 0, minQuantity: 5 })).toBe("out");
    expect(stockState({ quantity: -2, minQuantity: 5 })).toBe("check");
  });
  it("gleiche Operation ergibt dieselben Kennungen", () => {
    const a = idsFor("12345678-1234-4234-8234-123456789abc");
    const b = idsFor("12345678-1234-4234-8234-123456789abc");
    expect([a(), a()]).toEqual([b(), b()]);
    expect(a()).toBe("12345678-1234-4234-8234-000000000003");
  });
});

import { nextOccurrence, occurrences, scheduleLabel } from "./controls";
describe("Rhythmus wiederkehrender Arbeit", () => {
  it("monatlich am 31. rutscht nicht ab; Saison springt in den nächsten Saisonmonat", () => {
    expect(nextOccurrence({ unit: "month", every: 1, monthDay: 31 }, "2027-01-31T08:00:00.000Z", new Date("2027-01-31T09:00:00.000Z")).slice(0, 10)).toBe("2027-02-28");
    expect(nextOccurrence({ unit: "month", every: 1, monthDay: 31 }, "2027-02-28T08:00:00.000Z", new Date("2027-02-28T09:00:00.000Z")).slice(0, 10)).toBe("2027-03-31");
    expect(nextOccurrence({ unit: "week", every: 1, seasonFrom: 4, seasonTo: 10 }, "2026-10-26T07:00:00.000Z", new Date("2026-10-26T09:00:00.000Z")).slice(0, 7)).toBe("2027-04");
  });
  it("Saison über den Jahreswechsel (Winterdienst November–März)", () => {
    expect(nextOccurrence({ unit: "day", every: 1, seasonFrom: 11, seasonTo: 3 }, "2027-01-10T06:00:00.000Z", new Date("2027-01-10T07:00:00.000Z")).slice(0, 10)).toBe("2027-01-11");
    expect(nextOccurrence({ unit: "day", every: 1, seasonFrom: 11, seasonTo: 3 }, "2027-03-31T06:00:00.000Z", new Date("2027-03-31T07:00:00.000Z")).slice(0, 10)).toBe("2027-11-01");
    expect(scheduleLabel({ unit: "day", every: 1, seasonFrom: 11, seasonTo: 3 })).toBe("täglich · Nov.–März");
  });
});

describe("Jahresplan", () => {
  const base = { active: true, intervalDays: 7, pausedUntil: null };
  it("wöchentlich mit Saison: nur April bis Oktober", () => {
    const d = occurrences({ ...base, nextDueAt: "2027-04-05T05:00:00.000Z", schedule: { unit: "week", every: 1, seasonFrom: 4, seasonTo: 10 } }, new Date("2027-01-01"), new Date("2027-12-31T23:59:59Z"));
    expect(d.every((x) => x.getMonth() >= 3 && x.getMonth() <= 9)).toBe(true);
    expect(d.length).toBeGreaterThanOrEqual(29);
  });
  it("ausgesetzt: Termine vor dem Ende fallen weg", () => {
    const d = occurrences({ ...base, nextDueAt: "2027-01-04T07:00:00.000Z", schedule: { unit: "week", every: 1 }, pausedUntil: "2027-01-20T00:00:00.000Z" }, new Date("2027-01-01"), new Date("2027-01-31"));
    expect(d.map((x) => x.toISOString().slice(0, 10))).toEqual(["2027-01-25"]);
  });
  it("beendet: keine Termine", () => {
    expect(occurrences({ ...base, active: false, nextDueAt: "2027-01-04T07:00:00.000Z", schedule: null }, new Date("2027-01-01"), new Date("2027-12-31"))).toEqual([]);
  });
});

describe("Werktage", () => {
  it("täglich nur werktags: Freitag → Montag", () => {
    const fri = "2027-01-08T06:30:00.000Z"; // Freitag
    expect(new Date(nextOccurrence({ unit: "day", every: 1, workdays: true }, fri, new Date(fri))).getDay()).toBe(1);
    expect(scheduleLabel({ unit: "day", every: 1, workdays: true })).toBe("werktags");
  });
});
