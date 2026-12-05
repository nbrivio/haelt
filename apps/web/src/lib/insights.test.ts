import { describe, expect, it } from "vitest";
import type { WeatherAlert } from "@a-real/data";
import type { OpenEntry } from "./open";
import { buildInsights } from "./insights";

const entry = (p: Partial<OpenEntry>): OpenEntry => ({ key: "o-1", kind: "order", id: "1", title: "Storen klemmt", locationId: "b02", code: "B02", topId: "b02", place: "Neues Schulhaus", due: null, group: "week", sort: 1, when: null, late: false, danger: false, meta: [], mine: false, href: "/auftraege/detail?id=1", quick: null as never, action: "", ...p });
const frost: WeatherAlert = { kind: "frost", dayIndex: 0, date: "2026-12-06", title: "Heute Frost", detail: "-3° bis 2°", suggestion: "Zugänge und Treppen früh kontrollieren", severity: "warning" };
const storm: WeatherAlert = { kind: "storm", dayIndex: 1, date: "2026-12-07", title: "Morgen Sturm", detail: "Böen bis 80 km/h", suggestion: "Lose Teile sichern", severity: "warning" };
const base = { events: [], locations: [], lead: true };

describe("Heute wichtig", () => {
  it("ordnet nach Dringlichkeit: Gefahr, Wetter von heute früh, Überfälliges, Neues, späteres Wetter", () => {
    const list = buildInsights({ ...base, now: new Date(2026, 11, 6, 6, 30), alerts: [storm, frost], entries: [
      entry({ key: "o-2", group: "overdue", title: "Leuchtmittel ersetzen", when: "seit 24.11." }),
      entry({ key: "m-1", kind: "issue", group: "new", title: "Wasserhahn tropft" }),
      entry({ key: "o-3", group: "now", danger: true, title: "Glas auf dem Pausenplatz", code: "Z01" }),
    ] });
    expect(list.map((i) => i.key)).toEqual(["now", "w-frost-2026-12-06", "overdue", "issues", "w-storm-2026-12-07"]);
    expect(list[0]).toMatchObject({ tone: "danger", detail: "Glas auf dem Pausenplatz · Z01" });
    expect(list[2]!.detail).toBe("am längsten: Leuchtmittel ersetzen, seit 24.11.");
  });
  it("Frost am Nachmittag drängt nicht mehr vor; neue Meldungen sieht nur die Leitung", () => {
    const list = buildInsights({ ...base, lead: false, now: new Date(2026, 11, 6, 15), alerts: [frost], entries: [entry({ key: "o-2", group: "overdue" }), entry({ key: "m-1", kind: "issue", group: "new" })] });
    expect(list.map((i) => i.key)).toEqual(["overdue", "w-frost-2026-12-06"]);
  });
  it("ist leer, wenn nichts ansteht", () => {
    expect(buildInsights({ ...base, now: new Date(), alerts: [], entries: [entry({})] })).toEqual([]);
  });
});
