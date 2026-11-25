"use client";
import { useEffect, useRef, useState } from "react";
import { skyLabel, WEATHER_ATTRIBUTION, type Weather } from "@a-real/data";
import { cx } from "@/components/ui";
import { WeatherGlyph } from "@/components/weather-glyph";

const wd = new Intl.DateTimeFormat("de-CH", { weekday: "short", timeZone: "Europe/Zurich" });
const dayLabel = (iso: string, i: number) => (i === 0 ? "Heute" : i === 1 ? "Morgen" : wd.format(new Date(`${iso}T12:00:00`)));

/** Wetter als kompakte Anzeige auf dem Areal; öffnet die Prognose für die nächsten Tage. */
export function WeatherPill({ weather, place, alert }: { weather: Weather | null; place: string; alert: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const off = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", off); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", off); document.removeEventListener("keydown", esc); };
  }, [open]);
  if (!weather) return null;
  const t = weather.days[1];
  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={`Wetter ${place}: ${Math.round(weather.now.temp)} Grad, ${skyLabel[weather.now.sky]}. Prognose öffnen`}
        className={cx("flex h-11 items-center gap-2 rounded-full border bg-surface pl-2 pr-3 shadow-[0_6px_18px_rgb(22_27_25/0.12)] transition-colors hover:bg-selected", alert ? "border-ground" : "border-line")}>
        <WeatherGlyph sky={weather.now.sky} night={!weather.now.isDay} size={24} />
        <span className="tnum text-[17px] font-semibold">{Math.round(weather.now.temp)}°</span>
        {t && <span className="hidden items-center gap-1 border-l border-line pl-2 text-[13px] text-muted sm:flex">Morgen <WeatherGlyph sky={t.sky} size={18} /><span className="tnum">{Math.round(t.tMin)}°/{Math.round(t.tMax)}°</span></span>}
        {alert && <span className="h-2.5 w-2.5 rounded-full bg-signal ring-2 ring-ground" aria-hidden />}
      </button>
      {open && (
        <div className="absolute right-0 top-13 z-[4500] w-[min(92vw,360px)] rounded-lg border border-ground bg-surface p-4 shadow-[0_18px_48px_rgb(22_27_25/0.25)] motion-safe:animate-[ar-rise_200ms_cubic-bezier(0.2,0,0,1)]">
          <p className="text-[13px] text-muted">{place}</p>
          <p className="flex items-center gap-2 text-[28px] font-bold tracking-[-0.03em]"><WeatherGlyph sky={weather.now.sky} night={!weather.now.isDay} size={28} /><span className="tnum">{Math.round(weather.now.temp)}°</span><span className="text-[16px] font-medium tracking-normal">{skyLabel[weather.now.sky]}</span></p>
          <ul className="mt-3 grid grid-cols-4 gap-1 border-t border-line pt-3">
            {weather.days.slice(0, 4).map((d, i) => (
              <li key={d.date} className="flex flex-col items-center gap-1 rounded-md py-2 text-center">
                <span className="text-[13px] font-semibold">{dayLabel(d.date, i)}</span>
                <WeatherGlyph sky={d.sky} />
                <span className="tnum text-[13px]">{Math.round(d.tMin)}° / {Math.round(d.tMax)}°</span>
                {d.snowCm >= 0.5 ? <span className="tnum text-[12px] font-semibold">{Math.round(d.snowCm)} cm</span> : d.precipChance != null && <span className="tnum text-[12px] text-muted">{d.precipChance} %</span>}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[12px] text-muted">{WEATHER_ATTRIBUTION} · Stand {new Date(weather.fetchedAt).toLocaleTimeString("de-CH", { hour: "2-digit", minute: "2-digit" })}</p>
        </div>
      )}
    </div>
  );
}
