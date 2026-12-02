import { describe, expect, it } from "vitest";
import { composePlan, planDir, rect } from "./plan";
import { demoPlan } from "./seed";
import { sunPosition } from "./sun";
import { parseForecast } from "./weather";

const decor = { trees: [], paths: [], benches: [] };

describe("Plan mit Planbruch", () => {
  it("lässt nahe Gebäude, wie sie sind", () => {
    const p = composePlan({ north: 0, decor, shapes: { a: { poly: rect(0, 0, 10, 10), h: 8 }, b: { poly: rect(20, 0, 10, 10), h: 8 } } });
    expect(p.breaks).toEqual([]);
    expect(p.shapes.b!.poly[0]![0] - p.shapes.a!.poly[0]![0]).toBe(20);
  });
  it("rückt eine ferne Gruppe auf 12 m heran und nennt die echte Distanz", () => {
    const p = composePlan({ north: 0, decor, shapes: { a: { poly: rect(0, 0, 20, 10), h: 8 }, b: { poly: rect(0, 160, 20, 10), h: 8 } } });
    expect(p.breaks).toHaveLength(1);
    expect(p.breaks[0]!.meters).toBe(150);
    expect(p.shapes.b!.poly[0]![1] - p.shapes.a!.poly[2]![1]).toBe(12);
    expect(p.d).toBeLessThan(50);
  });
  it("misst nicht an Nachbarbauten", () => {
    const p = composePlan({ north: 0, decor, shapes: { a: { poly: rect(0, 0, 20, 10), h: 8 }, n: { context: true, poly: rect(0, 30, 20, 10), h: 8 }, b: { poly: rect(0, 60, 20, 10), h: 8 } } });
    expect(p.breaks[0]?.meters).toBe(50);
  });
  it("Demo Roggwil: Sporthalle über den Salbach mit Planbruch, alle Orte im Plan", () => {
    expect(demoPlan.breaks.map((b) => b.meters)).toEqual([39]);
    for (const k of ["b01", "b02", "b03", "b04", "z01", "z02", "z03", "z04", "z05", "z06"]) expect(demoPlan.shapes[k]).toBeDefined();
    expect(Object.values(demoPlan.shapes).filter((s) => s.of === "b02")).toHaveLength(2);
  });
  it("Nord und Himmelsrichtungen in Planachsen", () => {
    expect(planDir(0, 0)).toEqual([0, -1]);
    const [x, y] = planDir(90, 0);
    expect(x).toBeCloseTo(1); expect(y).toBeCloseTo(0);
  });
});

describe("Sonnenstand", () => {
  it("Mittag am längsten Tag in Roggwil: hoch im Süden", () => {
    const s = sunPosition({ lat: 47.5, lon: 9.4 }, new Date("2026-06-21T11:24:00Z"));
    expect(s.altitude).toBeCloseTo(65.9, 0);
    expect(s.azimuth).toBeCloseTo(180, -1);
  });
  it("Nacht im Dezember: unter dem Horizont", () => {
    expect(sunPosition({ lat: 47.5, lon: 9.4 }, new Date("2026-12-02T22:00:00Z")).altitude).toBeLessThan(-30);
  });
});

describe("Wetter stündlich", () => {
  it("liest Stunden, Schneehöhe und Sonnenzeiten", () => {
    const w = parseForecast({
      current: { temperature_2m: -1, weather_code: 71, wind_speed_10m: 5, is_day: 0, snow_depth: 0.04, cloud_cover: 90 },
      hourly: { time: ["2026-12-02T22:00", "2026-12-02T23:00"], temperature_2m: [-1, -2], weather_code: [71, 3], precipitation: [0.4, 0], precipitation_probability: [70, 10], is_day: [0, 0] },
      daily: { time: ["2026-12-02"], weather_code: [71], temperature_2m_max: [3], temperature_2m_min: [-3], precipitation_sum: [1], snowfall_sum: [1], wind_gusts_10m_max: [20], precipitation_probability_max: [70], sunrise: ["2026-12-02T07:45"], sunset: ["2026-12-02T16:38"] },
    });
    expect(w.now.snowDepthCm).toBe(4);
    expect(w.hours).toHaveLength(2);
    expect(w.hours![0]).toMatchObject({ sky: "snow", precipChance: 70, isDay: false });
    expect(w.days[0]!.sunrise).toBe("2026-12-02T07:45");
  });
});
