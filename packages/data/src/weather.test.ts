import { describe, expect, it } from "vitest";
import { fetchWeather, parseForecast, skyOf, weatherAlerts, type Weather } from "./weather";
import { forecastRoggwil } from "./__fixtures__/weather";

const base = parseForecast(forecastRoggwil);
const withDay = (patch: Partial<Weather["days"][number]>, i = 1): Weather => ({ ...base, days: base.days.map((d, k) => (k === i ? { ...d, ...patch } : d)) });

describe("Wetter", () => {
  it("liest die echte Antwort", () => {
    expect(base.now).toMatchObject({ temp: 1.2, sky: "cloudy", isDay: false });
    expect(base.days).toHaveLength(4);
    expect(base.days[1]).toMatchObject({ date: "2026-11-26", sky: "snow", tMin: -1, precipChance: 38 });
  });
  it("übersetzt Wettercodes", () => {
    expect([0, 2, 3, 45, 53, 63, 81, 73, 95].map(skyOf)).toEqual(["clear", "partly", "cloudy", "fog", "drizzle", "rain", "showers", "snow", "thunder"]);
  });
  it("leitet aus der echten Prognose Schnee morgen ab und priorisiert nach Tag", () => {
    const a = weatherAlerts(base);
    expect(a[0]).toMatchObject({ kind: "snow", dayIndex: 1, title: "Morgen Schneefall möglich" });
    expect(a.map((x) => x.dayIndex)).toEqual([...a.map((x) => x.dayIndex)].sort());
  });
  it("erkennt Schnee in cm, Glätte, Sturm, Starkregen und Hitze", () => {
    expect(weatherAlerts(withDay({ snowCm: 8 }))[0]).toMatchObject({ kind: "snow", severity: "danger", title: "Morgen Schnee" });
    expect(weatherAlerts(withDay({ sky: "rain", tMin: -1, precipMm: 3 }))[0]).toMatchObject({ kind: "frost", severity: "danger" });
    expect(weatherAlerts(withDay({ sky: "cloudy", gustKmh: 85 })).some((x) => x.kind === "storm" && x.severity === "danger")).toBe(true);
    expect(weatherAlerts(withDay({ sky: "rain", tMin: 10, precipMm: 25 })).some((x) => x.kind === "heavyRain")).toBe(true);
    expect(weatherAlerts(withDay({ sky: "clear", tMin: 18, tMax: 32 })).some((x) => x.kind === "heat")).toBe(true);
  });
  it("meldet nichts bei ruhigem Wetter", () => {
    const calm: Weather = { ...base, days: base.days.map((d) => ({ ...d, sky: "clear", tMin: 5, tMax: 12, snowCm: 0, precipMm: 0, gustKmh: 20 })) };
    expect(weatherAlerts(calm)).toEqual([]);
  });
  it("baut die Anfrage korrekt und meldet Fehler", async () => {
    let url = "";
    const w = await fetchWeather({ lat: 47.5, lon: 9.397 }, undefined, async (u) => { url = u; return { ok: true, status: 200, json: async () => forecastRoggwil }; });
    expect(url).toContain("snowfall_sum");
    expect(url).toContain("timezone=Europe%2FZurich");
    expect(w.days[0]!.date).toBe("2026-11-25");
    await expect(fetchWeather({ lat: 47.5, lon: 9.397 }, undefined, async () => ({ ok: false, status: 429, json: async () => ({}) }))).rejects.toThrow(/429/);
    expect(() => parseForecast({})).toThrow();
  });
});
