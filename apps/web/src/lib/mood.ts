import type { Sky, Weather } from "@a-real/data";

/**
 * Stimmung der 3D-Szene aus echtem Wetter und Tageszeit. Reine Funktion, damit sie testbar bleibt.
 * Farben leiten sich aus der a—real-Palette ab (Ground, Concrete, Open Sky, Signal).
 */
export type Season = "winter" | "spring" | "summer" | "autumn";
export type Precip = "none" | "rain" | "snow";
export interface Mood {
  season: Season; sky: Sky; night: boolean; snowCover: boolean; precip: Precip; precipAmount: number; fog: number;
  background: string; sun: { color: string; intensity: number }; ambient: number; windowsLit: boolean; label: string;
}
export interface MoodOverride { season?: Season; sky?: Sky; night?: boolean }

export const seasonOf = (d: Date): Season => {
  const m = d.getMonth();
  return m <= 1 || m === 11 ? "winter" : m <= 4 ? "spring" : m <= 7 ? "summer" : "autumn";
};
export const seasonLabel: Record<Season, string> = { winter: "Winter", spring: "Frühling", summer: "Sommer", autumn: "Herbst" };
const skyText: Record<Sky, string> = { clear: "klar", partly: "teils bewölkt", cloudy: "bewölkt", fog: "Nebel", drizzle: "Niesel", rain: "Regen", showers: "Schauer", snow: "Schnee", thunder: "Gewitter" };

export function moodOf(weather: Weather | null, now: Date, o: MoodOverride = {}): Mood {
  const season = o.season ?? seasonOf(now);
  const sky: Sky = o.sky ?? weather?.now.sky ?? "partly";
  const hour = now.getHours();
  const night = o.night ?? (weather ? !weather.now.isDay : hour < 7 || hour >= 18);
  const snowing = sky === "snow";
  const snowCover = snowing || (!o.sky && (weather?.days[0]?.snowCm ?? 0) > 0);
  const precip: Precip = snowing ? "snow" : ["rain", "showers", "drizzle", "thunder"].includes(sky) ? "rain" : "none";
  const precipAmount = sky === "drizzle" ? 0.35 : sky === "showers" ? 0.7 : precip === "none" ? 0 : 1;
  const fog = sky === "fog" ? 0.9 : sky === "cloudy" || precip !== "none" ? 0.25 : 0;
  const day = {
    clear: { bg: "#DCE6EE", sun: "#FFF4E2", i: 2.6, a: 0.55 }, partly: { bg: "#DFE5E8", sun: "#FFF6EA", i: 2.1, a: 0.62 },
    cloudy: { bg: "#E2E3DE", sun: "#F3F1E8", i: 1.35, a: 0.8 }, fog: { bg: "#E8E8E3", sun: "#F3F1E8", i: 1.1, a: 0.9 },
    drizzle: { bg: "#D3D9DC", sun: "#EEF0EC", i: 1.15, a: 0.8 }, rain: { bg: "#C9D2D8", sun: "#E8ECEC", i: 1.0, a: 0.78 },
    showers: { bg: "#CFD8DE", sun: "#EEF0EC", i: 1.3, a: 0.75 }, snow: { bg: "#EEF2F4", sun: "#FFFFFF", i: 1.5, a: 0.9 },
    thunder: { bg: "#B9C3CA", sun: "#DDE2E3", i: 0.9, a: 0.7 },
  }[sky];
  return {
    season, sky, night, snowCover, precip, precipAmount, fog,
    background: night ? "#0B2D24" : day.bg,
    sun: night ? { color: "#C8D8E6", intensity: 0.45 } : { color: day.sun, intensity: day.i },
    ambient: night ? 0.32 : day.a,
    windowsLit: night,
    label: `${seasonLabel[season]}, ${night ? "Nacht, " : ""}${skyText[sky]}`,
  };
}
