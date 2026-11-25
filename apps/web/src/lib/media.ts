"use client";
import { useEffect, useState } from "react";

/** Breakpoint als Zustand. Erster Wert false, damit Server und erster Client-Render gleich sind. */
export function useMedia(query: string): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const mq = matchMedia(query);
    const set = () => setOn(mq.matches);
    set(); mq.addEventListener("change", set);
    return () => mq.removeEventListener("change", set);
  }, [query]);
  return on;
}
/** Desktop und Tablet quer: Areal als Bühne. */
export const useWide = () => useMedia("(min-width: 1024px)");
/** Tablet hochkant und grösser: Listen zweispaltig. */
export const useSplit = () => useMedia("(min-width: 768px)");
