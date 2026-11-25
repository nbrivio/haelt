import { describe, expect, it } from "vitest";
import { moodOf, seasonOf } from "./mood";

describe("Szenenstimmung", () => {
  it("Jahreszeit aus dem Datum", () => {
    expect(["2026-01-10", "2026-04-10", "2026-07-10", "2026-11-25"].map((d) => seasonOf(new Date(d)))).toEqual(["winter", "spring", "summer", "autumn"]);
  });
  it("Nacht färbt den Hintergrund Ground und lässt Fenster leuchten", () => {
    const m = moodOf(null, new Date("2026-11-25T00:30:00"));
    expect(m).toMatchObject({ night: true, background: "#0B2D24", windowsLit: true, season: "autumn" });
  });
  it("Vorschau überschreibt Wetter und Zeit", () => {
    const m = moodOf(null, new Date("2026-11-25T12:00:00"), { sky: "snow", night: false, season: "winter" });
    expect(m).toMatchObject({ precip: "snow", snowCover: true, night: false, season: "winter" });
    expect(moodOf(null, new Date("2026-07-01T12:00:00"), { sky: "rain", night: false }).precip).toBe("rain");
  });
});
