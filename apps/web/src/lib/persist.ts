"use client";
import { useEffect, useState } from "react";

/** Zustand, der lokal erhalten bleibt (z. B. eingeklappte Bereiche). Nur Bequemlichkeit, keine Daten. */
export function usePersisted<T>(key: string, initial: T): [T, (v: T) => void] {
  const [v, setV] = useState<T>(initial);
  useEffect(() => {
    // Einmalig nach dem Mounten aus dem Browser lesen
    // eslint-disable-next-line react-hooks/set-state-in-effect
    try { const raw = localStorage.getItem(`a-real.ui.${key}`); if (raw != null) setV(JSON.parse(raw) as T); } catch { /* egal */ }
  }, [key]);
  const set = (n: T) => { setV(n); try { localStorage.setItem(`a-real.ui.${key}`, JSON.stringify(n)); } catch { /* egal */ } };
  return [v, set];
}
