"use client";
import { useEffect, useState } from "react";
import { fetchWeather, type Weather } from "@a-real/data";
import type { GeoPoint } from "@a-real/domain";

const TTL = 30 * 60 * 1000;
type State = { weather: Weather | null; error: string | null; loading: boolean };

/** Prognose für einen Ort; 30 Minuten im Sitzungsspeicher, damit der Dienst geschont wird. */
export function useWeather(p: GeoPoint | null): State {
  const [s, setS] = useState<State>({ weather: null, error: null, loading: !!p });
  const key = p ? `a-real.weather.${p.lat.toFixed(3)},${p.lon.toFixed(3)}` : null;
  useEffect(() => {
    if (!p || !key) return;
    try {
      const c = JSON.parse(sessionStorage.getItem(key) ?? "null") as Weather | null;
      if (c && Date.now() - new Date(c.fetchedAt).getTime() < TTL) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setS({ weather: c, error: null, loading: false });
        return;
      }
    } catch { /* kein Cache */ }
    const ctrl = new AbortController();
    fetchWeather(p, ctrl.signal)
      .then((w) => { try { sessionStorage.setItem(key, JSON.stringify(w)); } catch { /* voll */ } setS({ weather: w, error: null, loading: false }); })
      .catch((e: unknown) => { if (!(e instanceof Error && e.name === "AbortError")) setS({ weather: null, error: "Wetter gerade nicht verfügbar", loading: false }); });
    return () => ctrl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return s;
}
