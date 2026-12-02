"use client";
import { useCallback, useEffect, useState } from "react";

/** Darstellung (ADR 0009, Nachtrag 0.9): Standard hell; dunkel oder wie das System sind wählbar pro Gerät. */
export type ThemeChoice = "hell" | "dunkel" | "system";
export const THEME_KEY = "a-real.darstellung";

/** Läuft vor dem ersten Zeichnen im <head>, damit nichts aufblitzt. */
export const themeBoot = `try{var t=localStorage.getItem("${THEME_KEY}")||"hell";var d=t==="dunkel"||(t==="system"&&matchMedia("(prefers-color-scheme: dark)").matches);if(d)document.documentElement.dataset.theme="dark"}catch(e){}`;

function apply(choice: ThemeChoice, animate = false) {
  const root = document.documentElement;
  if (animate && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    root.classList.add("ar-theme-switch");
    window.setTimeout(() => root.classList.remove("ar-theme-switch"), 320);
  }
  const dark = choice === "dunkel" || (choice === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  if (dark) document.documentElement.dataset.theme = "dark"; else delete document.documentElement.dataset.theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#0A2724" : "#0A2724");
}

export function useTheme(): [ThemeChoice, (c: ThemeChoice) => void] {
  const [choice, setChoice] = useState<ThemeChoice>("hell");
  useEffect(() => {
    let c: ThemeChoice = "hell";
    try { const v = localStorage.getItem(THEME_KEY); if (v === "dunkel" || v === "system") c = v; } catch { /* privat */ }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setChoice(c);
  }, []);
  useEffect(() => {
    if (choice !== "system") return;
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const on = () => apply("system", true);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [choice]);
  const set = useCallback((c: ThemeChoice) => {
    try { localStorage.setItem(THEME_KEY, c); } catch { /* privat */ }
    setChoice(c); apply(c, true);
  }, []);
  return [choice, set];
}

/** Ist gerade dunkel? Für Komponenten mit eigenen Farben (Wortmarke). */
export function useIsDark(): boolean {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const el = document.documentElement;
    const read = () => setDark(el.dataset.theme === "dark");
    read();
    const mo = new MutationObserver(read);
    mo.observe(el, { attributes: true, attributeFilter: ["data-theme"] });
    return () => mo.disconnect();
  }, []);
  return dark;
}
