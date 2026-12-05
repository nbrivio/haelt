"use client";
import { useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { cx } from "@/components/ui";

/**
 * Kleine Bewegungen (ADR 0035): jede sagt, was gerade passiert ist. Ein Haken zeichnet sich, eine Zahl rollt
 * zum neuen Wert, eine Liste rückt nach. Alles kurz, mit derselben Kurve, und mit «Bewegung reduzieren» aus.
 */

const reduced = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** Haken, der sich zeichnet. Mit `draw={false}` steht er einfach da. */
export function Tick({ size = 16, draw = true, className }: { size?: 16 | 20; draw?: boolean; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden className={cx("shrink-0", className)}>
      <path d="M5 12.6l4.6 4.6L19 7.6" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" pathLength={1} className={draw ? "ar-tick" : undefined} />
    </svg>
  );
}

/** Wartet auf den Server: ein ruhiger Ring an der Stelle des Hakens, damit nichts die Breite ändert. */
export function Ring({ size = 16, className }: { size?: 16 | 20; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden className={cx("shrink-0 motion-safe:animate-spin", className)}>
      <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeDasharray="34 20" />
    </svg>
  );
}

/**
 * Zahl oder kurzes Wort, das zum neuen Wert rollt: mehr kommt von unten, weniger von oben.
 * Beim ersten Erscheinen steht der Wert still.
 */
export function Roll({ value, className }: { value: number | string; className?: string }) {
  const [s, setS] = useState<{ cur: number | string; prev: number | string | null; dir: 1 | -1; n: number }>({ cur: value, prev: null, dir: 1, n: 0 });
  if (s.cur !== value) setS({ cur: value, prev: s.cur, dir: typeof value === "number" && typeof s.cur === "number" && value < s.cur ? -1 : 1, n: s.n + 1 });
  return (
    <span className={cx("inline-grid [clip-path:inset(-0.12em_-0.1em)]", className)} style={{ "--ar-dir": s.dir } as CSSProperties}>
      <span key={s.n} className={cx("[grid-area:1/1]", s.n > 0 && "ar-roll-in")}>{s.cur}</span>
      {s.prev !== null && <span key={`o${s.n}`} aria-hidden className="ar-roll-out [grid-area:1/1]" onAnimationEnd={() => setS((x) => ({ ...x, prev: null }))}>{s.prev}</span>}
    </span>
  );
}

const topIn = (el: HTMLElement, box: HTMLElement) => {
  let y = 0;
  for (let e: HTMLElement | null = el; e && e !== box; e = e.offsetParent as HTMLElement | null) y += e.offsetTop;
  return y;
};

/**
 * Nachrücken: verschwindet oder erscheint in einer Liste etwas, gleiten die übrigen Zeilen an ihren neuen Platz,
 * statt zu springen. Der Behälter bekommt den Ref und `relative`, jede bewegliche Zeile `data-flip="<schlüssel>"`.
 * Gemessen wird die Lage im Layout (ohne laufende Verschiebungen), darum stören sich Bewegungen nicht.
 */
export function useFlip<T extends HTMLElement>(): RefObject<T | null> {
  const ref = useRef<T>(null);
  const last = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box) { last.current = new Map(); return; }
    const next = new Map<string, number>();
    const moved: [HTMLElement, number][] = [];
    for (const el of box.querySelectorAll<HTMLElement>("[data-flip]")) {
      const key = el.dataset.flip!;
      const y = topIn(el, box);
      next.set(key, y);
      const before = last.current.get(key);
      if (before !== undefined && Math.abs(before - y) > 1 && Math.abs(before - y) < 600 && !el.classList.contains("ar-leave")) moved.push([el, before - y]);
    }
    last.current = next;
    if (!moved.length || reduced()) return;
    for (const [el, dy] of moved) el.animate([{ transform: `translateY(${dy}px)` }, { transform: "none" }], { duration: 280, easing: "cubic-bezier(0.2, 0, 0, 1)" });
  });
  return ref;
}
