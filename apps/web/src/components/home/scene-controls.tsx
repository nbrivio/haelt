"use client";
import { useEffect, useRef, useState } from "react";
import type { Sky } from "@a-real/data";
import { seasonLabel, type Mood, type MoodOverride, type Season } from "@/lib/mood";
import { cx, Icon } from "@/components/ui";
import { WeatherGlyph } from "@/components/weather-glyph";

/** Steuerung der Bühne: Kamerafahrt, Ansicht (live oder Vorschau), Zoomen, ganzes Areal. Drehen geht mit Finger oder Maus. */
export function SceneControls({ mood, override, setOverride, tour, setTour, onZoom, onReset, className, style }: {
  mood: Mood; override: MoodOverride; setOverride(o: MoodOverride): void; tour: boolean; setTour(v: boolean): void;
  onZoom(f: number): void; onReset(): void; className?: string; style?: React.CSSProperties;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const live = !override.season && !override.sky && override.night === undefined;
  useEffect(() => {
    if (!open) return;
    const off = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", off);
    return () => document.removeEventListener("mousedown", off);
  }, [open]);
  const b = "grid h-11 w-11 place-items-center text-ink transition-colors duration-[120ms] hover:bg-selected";
  const chip = (on: boolean) => cx("inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium transition-colors", on ? "border-primary bg-primary text-on-primary" : "border-line bg-surface hover:bg-selected");

  return (
    <div ref={ref} className={cx("z-[3000] flex items-end gap-2", className)} style={style} onPointerDown={(e) => e.stopPropagation()}>
      <div className="relative">
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} title={mood.label}
          className="flex h-11 items-center gap-2 rounded-full border border-line bg-surface/95 pl-2 pr-3 text-[13px] font-medium shadow-[0_6px_18px_rgb(22_27_25/0.12)] backdrop-blur hover:bg-selected">
          <span className={cx("h-2 w-2 rounded-full", live ? "bg-success" : "bg-signal ring-1 ring-ground")} aria-hidden />
          {live ? "Live" : "Vorschau"}<span className="hidden 2xl:inline"> · {mood.label}</span>
        </button>
        {open && (
          <div className="absolute bottom-13 right-0 w-[min(92vw,340px)] rounded-lg border border-ground bg-surface p-4 shadow-[0_18px_48px_rgb(22_27_25/0.25)] motion-safe:animate-[ar-rise_200ms_cubic-bezier(0.2,0,0,1)]">
            <p className="text-[13px] font-semibold">Ansicht des Areals</p>
            <p className="mb-3 text-[13px] text-muted">Live zeigt Jahreszeit, Tageszeit und Wetter von jetzt.</p>
            <div className="flex flex-wrap gap-1.5">
              {(["winter", "spring", "summer", "autumn"] as Season[]).map((s) => (
                <button key={s} type="button" className={chip(mood.season === s && !!override.season)} onClick={() => setOverride({ ...override, season: s })}>{seasonLabel[s]}</button>
              ))}
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {([["clear", "Sonne"], ["cloudy", "Bewölkt"], ["rain", "Regen"], ["snow", "Schnee"], ["fog", "Nebel"]] as [Sky, string][]).map(([s, l]) => (
                <button key={s} type="button" className={chip(override.sky === s)} onClick={() => setOverride({ ...override, sky: s })}><WeatherGlyph sky={s} size={18} />{l}</button>
              ))}
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <button type="button" className={chip(override.night === false)} onClick={() => setOverride({ ...override, night: false })}>Tag</button>
              <button type="button" className={chip(override.night === true)} onClick={() => setOverride({ ...override, night: true })}>Nacht</button>
            </div>
            <button type="button" disabled={live} onClick={() => { setOverride({}); setOpen(false); }}
              className="mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md bg-ground text-[14px] font-semibold text-concrete disabled:opacity-40">
              <span className="h-2 w-2 rounded-full bg-growth" aria-hidden />Zurück zu live
            </button>
          </div>
        )}
      </div>
      <button type="button" onClick={() => setTour(!tour)} aria-pressed={tour} aria-label="Kamerafahrt" title="Kamerafahrt"
        className={cx("hidden h-11 items-center gap-2 rounded-full border px-4 text-[13px] font-semibold shadow-[0_6px_18px_rgb(22_27_25/0.12)] sm:flex", tour ? "border-ground bg-growth text-ground" : "border-line bg-surface/95 hover:bg-selected")}>
        <Icon name="rounds" size={20} /><span className="hidden 2xl:inline">{tour ? "Kamerafahrt aus" : "Kamerafahrt"}</span>
      </button>
      <div className="flex flex-col overflow-hidden rounded-md border border-line bg-surface/95 shadow-[0_6px_18px_rgb(22_27_25/0.12)] backdrop-blur">
        <button type="button" className={b} aria-label="Hineinzoomen" onClick={() => onZoom(1.25)}><Icon name="plus" size={20} /></button>
        <button type="button" className={cx(b, "border-t border-line")} aria-label="Herauszoomen" onClick={() => onZoom(1 / 1.25)}>
          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden><path d="M5 12H19" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
        </button>
        <button type="button" className={cx(b, "border-t border-line")} aria-label="Ganzes Areal zeigen" title="Ganzes Areal zeigen" onClick={onReset}>
          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></svg>
        </button>
      </div>
    </div>
  );
}
