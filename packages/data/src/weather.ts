import type { GeoPoint } from "@a-real/domain";

/**
 * Wetter über Open-Meteo (Modelle u. a. von MeteoSwiss), direkt aus dem Browser.
 * Daten unter CC BY 4.0, Quellenangabe Pflicht. Die freie API ist nur für nicht-kommerzielle Nutzung:
 * vor dem kommerziellen Betrieb Abo mit API-Schlüssel oder Wechsel auf MeteoSwiss-Daten über das Backend.
 */
export const WEATHER_ATTRIBUTION = "Wetter: Open-Meteo, CC BY 4.0";
const BASE = "https://api.open-meteo.com/v1/forecast";

export type Sky = "clear" | "partly" | "cloudy" | "fog" | "drizzle" | "rain" | "snow" | "showers" | "thunder";
export interface WeatherDay { date: string; sky: Sky; code: number; tMax: number; tMin: number; precipMm: number; snowCm: number; gustKmh: number; precipChance: number | null; sunrise?: string; sunset?: string }
/** Eine Stunde der Prognose; Zeit lokal (Europe/Zurich) wie von Open-Meteo geliefert, ohne Zone. */
export interface WeatherHour { time: string; temp: number; sky: Sky; code: number; precipMm: number; precipChance: number | null; isDay: boolean }
export interface WeatherNow { temp: number; sky: Sky; code: number; windKmh: number; isDay: boolean; precipMm?: number; snowfallCm?: number; snowDepthCm?: number; cloud?: number }
export interface Weather { now: WeatherNow; days: WeatherDay[]; hours?: WeatherHour[]; fetchedAt: string }

/** WMO-Wettercodes, so wie Open-Meteo sie liefert. */
export function skyOf(code: number): Sky {
  if (code === 0 || code === 1) return "clear";
  if (code === 2) return "partly";
  if (code === 3) return "cloudy";
  if (code === 45 || code === 48) return "fog";
  if (code >= 51 && code <= 57) return "drizzle";
  if ((code >= 61 && code <= 67) || code === 80 || code === 81 || code === 82) return code >= 80 ? "showers" : "rain";
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "snow";
  if (code >= 95) return "thunder";
  return "cloudy";
}
export const skyLabel: Record<Sky, string> = {
  clear: "Sonnig", partly: "Teils bewölkt", cloudy: "Bewölkt", fog: "Nebel", drizzle: "Nieselregen",
  rain: "Regen", snow: "Schnee", showers: "Schauer", thunder: "Gewitter",
};

const n = (v: unknown, d = 0) => (typeof v === "number" && Number.isFinite(v) ? v : d);
const arr = (o: Record<string, unknown>, k: string): unknown[] => (Array.isArray(o[k]) ? (o[k] as unknown[]) : []);

export function parseForecast(body: unknown, now = new Date()): Weather {
  if (typeof body !== "object" || body === null) throw new Error("Unerwartete Wetterantwort");
  const b = body as Record<string, unknown>;
  const cur = (b.current ?? {}) as Record<string, unknown>;
  const daily = (b.daily ?? {}) as Record<string, unknown>;
  const dates = arr(daily, "time").filter((x): x is string => typeof x === "string");
  if (!dates.length || typeof cur.temperature_2m !== "number") throw new Error("Unerwartete Wetterantwort");
  const at = (k: string, i: number) => n(arr(daily, k)[i]);
  const str = (k: string, i: number) => { const v = arr(daily, k)[i]; return typeof v === "string" ? v : undefined; };
  const hourly = (b.hourly ?? {}) as Record<string, unknown>;
  const hAt = (k: string, i: number) => n(arr(hourly, k)[i]);
  const hours: WeatherHour[] = arr(hourly, "time").flatMap((t, i) => typeof t === "string" ? [{
    time: t, temp: hAt("temperature_2m", i), code: hAt("weather_code", i), sky: skyOf(hAt("weather_code", i)), precipMm: hAt("precipitation", i),
    precipChance: typeof arr(hourly, "precipitation_probability")[i] === "number" ? (arr(hourly, "precipitation_probability")[i] as number) : null,
    isDay: n(arr(hourly, "is_day")[i], 1) === 1,
  }] : []);
  const opt = (k: string) => (typeof cur[k] === "number" ? (cur[k] as number) : undefined);
  return {
    now: { temp: n(cur.temperature_2m), code: n(cur.weather_code), sky: skyOf(n(cur.weather_code)), windKmh: n(cur.wind_speed_10m), isDay: n(cur.is_day, 1) === 1,
      precipMm: opt("precipitation"), snowfallCm: opt("snowfall"), cloud: opt("cloud_cover"),
      // Open-Meteo liefert die Schneehöhe in Metern.
      snowDepthCm: opt("snow_depth") !== undefined ? Math.round(opt("snow_depth")! * 1000) / 10 : undefined },
    hours,
    days: dates.map((date, i) => ({
      date, code: at("weather_code", i), sky: skyOf(at("weather_code", i)),
      tMax: at("temperature_2m_max", i), tMin: at("temperature_2m_min", i), precipMm: at("precipitation_sum", i),
      snowCm: at("snowfall_sum", i), gustKmh: at("wind_gusts_10m_max", i),
      precipChance: typeof arr(daily, "precipitation_probability_max")[i] === "number" ? (arr(daily, "precipitation_probability_max")[i] as number) : null,
      sunrise: str("sunrise", i), sunset: str("sunset", i),
    })),
    fetchedAt: now.toISOString(),
  };
}

export type AlertKind = "snow" | "frost" | "storm" | "heat" | "heavyRain" | "thunder";
export interface WeatherAlert { kind: AlertKind; dayIndex: number; date: string; title: string; detail: string; /** Vorschlag für die Arbeit, keine automatische Massnahme. */ suggestion: string; severity: "warning" | "danger" }

/**
 * Leitet aus der Prognose Hinweise für den Betrieb ab (heute bis übermorgen).
 * Schwellen sind Arbeitsannahmen und mit dem Team zu bestätigen; die App sagt nie, dass Wege eisfrei sind.
 */
export function weatherAlerts(w: Weather, horizon = 3): WeatherAlert[] {
  const out: WeatherAlert[] = [];
  const dayName = (i: number) => (i === 0 ? "Heute" : i === 1 ? "Morgen" : "Übermorgen");
  w.days.slice(0, horizon).forEach((d, i) => {
    const when = dayName(i);
    if (d.snowCm >= 0.5) {
      out.push({ kind: "snow", dayIndex: i, date: d.date, severity: d.snowCm >= 5 ? "danger" : "warning",
        title: `${when} Schnee`, detail: `rund ${Math.round(d.snowCm)} cm, ${Math.round(d.tMin)}° bis ${Math.round(d.tMax)}°`,
        suggestion: "Winterdienst einplanen: Zugänge, Treppen, Pausenplatz" });
    } else if (d.tMin <= 0 && d.precipMm > 0) {
      out.push({ kind: "frost", dayIndex: i, date: d.date, severity: "danger", title: `${when} Glätte möglich`,
        detail: `Tiefst ${Math.round(d.tMin)}° und ${d.precipMm.toFixed(1)} mm Niederschlag`, suggestion: "Streudienst bereitstellen, Zugänge früh kontrollieren" });
    } else if (d.sky === "snow" && (d.precipChance ?? 100) >= 30) {
      out.push({ kind: "snow", dayIndex: i, date: d.date, severity: "warning", title: `${when} Schneefall möglich`,
        detail: `${d.precipChance != null ? `${d.precipChance} % Wahrscheinlichkeit, ` : ""}${Math.round(d.tMin)}° bis ${Math.round(d.tMax)}°`,
        suggestion: "Streumittel und Schneeschaufeln bereitstellen" });
    } else if (d.tMin <= 0) {
      out.push({ kind: "frost", dayIndex: i, date: d.date, severity: "warning", title: `${when} Frost`,
        detail: `Tiefst ${Math.round(d.tMin)}°, Reifglätte möglich`, suggestion: "Zugänge und Treppen früh kontrollieren" });
    }
    if (d.gustKmh >= 60) {
      out.push({ kind: "storm", dayIndex: i, date: d.date, severity: d.gustKmh >= 80 ? "danger" : "warning", title: `${when} Sturmböen`,
        detail: `Böen bis ${Math.round(d.gustKmh)} km/h`, suggestion: "Lose Gegenstände sichern, Storen hochfahren" });
    }
    if (d.precipMm >= 20 && d.snowCm < 0.5) {
      out.push({ kind: "heavyRain", dayIndex: i, date: d.date, severity: "warning", title: `${when} Starkregen`,
        detail: `${Math.round(d.precipMm)} mm`, suggestion: "Abläufe und Dachrinnen prüfen" });
    }
    if (d.sky === "thunder") {
      out.push({ kind: "thunder", dayIndex: i, date: d.date, severity: "warning", title: `${when} Gewitter`,
        detail: skyLabel.thunder, suggestion: "Aussenanlagen im Blick behalten, Sportplatz bei Blitz räumen" });
    }
    if (d.tMax >= 30) {
      out.push({ kind: "heat", dayIndex: i, date: d.date, severity: "warning", title: `${when} Hitze`,
        detail: `bis ${Math.round(d.tMax)}°`, suggestion: "Früh lüften, Beschattung schliessen, Trinkwasser bereitstellen" });
    }
  });
  return out.sort((a, b) => a.dayIndex - b.dayIndex || (a.severity === "danger" ? -1 : 1));
}

type Fetch = (url: string, init?: { signal?: AbortSignal }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

export async function fetchWeather(p: GeoPoint, signal?: AbortSignal, fetchFn: Fetch = (u, i) => fetch(u, i)): Promise<Weather> {
  const url = `${BASE}?latitude=${p.lat.toFixed(4)}&longitude=${p.lon.toFixed(4)}`
    + "&current=temperature_2m,weather_code,wind_speed_10m,is_day,precipitation,snowfall,snow_depth,cloud_cover"
    + "&hourly=temperature_2m,weather_code,precipitation,precipitation_probability,is_day"
    + "&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,snowfall_sum,wind_gusts_10m_max,precipitation_probability_max,sunrise,sunset"
    + "&timezone=Europe%2FZurich&forecast_days=6";
  const res = await fetchFn(url, { signal });
  if (!res.ok) throw new Error(`Wetterdienst antwortet mit Status ${res.status}`);
  return parseForecast(await res.json());
}
