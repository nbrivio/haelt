"use client";
import { skyLabel, WEATHER_ATTRIBUTION, type Sky, type Weather } from "@a-real/data";
import { cx } from "@/components/ui";

type Move = "turn" | "sway" | "fall" | "snow" | "flash";

/**
 * Wettersymbol in Punkten, passend zum Punktbild der Bühne. currentColor, 24 × 24.
 * Mit `live` (nur das grosse Zeichen für «jetzt») bewegt es sich leise: die Sonne dreht, Wolken wiegen, Regen und Schnee fallen.
 */
export function SkyGlyph({ sky, night = false, size = 24, className, live = false }: { sky: Sky; night?: boolean; size?: number; className?: string; live?: boolean }) {
  const dots: [x: number, y: number, r: number, move?: Move][] = [];
  let pivot = "12px 12px";
  const ring = (cx: number, cy: number, r: number, n: number, d = 1.1, move?: Move) => { for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; dots.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r, d, move]); } };
  const cloud = (cy: number) => {
    for (const [x, y] of [[7, cy], [10, cy - 2.4], [13.5, cy - 3.2], [17, cy - 1.6], [19, cy + 0.4], [5, cy + 2], [8.5, cy + 2.4], [12, cy + 2.4], [15.5, cy + 2.4], [19, cy + 2.6], [11, cy], [14.5, cy]] as const) dots.push([x, y, 1.15, "sway"]);
  };
  if (sky === "clear") {
    if (night) { for (const [x, y] of [[13, 5], [9.5, 6.5], [7.5, 9.5], [7, 13], [8.5, 16.5], [11.5, 18.5], [15, 19], [18, 17.5], [12, 11.5]] as const) dots.push([x, y, 1.2]); }
    else { dots.push([12, 12, 3]); ring(12, 12, 8, 8, 1.2, "turn"); }
  } else if (sky === "partly") {
    pivot = "9px 8px";
    dots.push([9, 8, 2.2]); ring(9, 8, 5.4, 7, 0.9, "turn"); cloud(15);
  } else if (sky === "cloudy") { cloud(11); }
  else if (sky === "fog") { for (const y of [7, 11, 15, 19]) for (let x = 4 + (y % 2); x <= 20; x += 3) dots.push([x, y, 1, y % 2 ? "sway" : undefined]); }
  else {
    cloud(8);
    if (sky === "snow") { for (const [x, y] of [[7, 16], [12, 15], [17, 16], [9.5, 20], [14.5, 20]] as const) { dots.push([x, y, 1, "snow"]); ring(x, y, 1.8, 4, 0.55, "snow"); } }
    else if (sky === "thunder") { for (const [x, y] of [[13, 13.5], [11.5, 15.5], [10, 17.5], [12.5, 17.5], [11, 19.5], [9.5, 21.5]] as const) dots.push([x, y, 1.05, "flash"]); }
    else { const n = sky === "drizzle" ? 1 : 2; for (const x of [7, 11.5, 16]) for (let i = 0; i <= n; i++) dots.push([x - i * 0.8, 15 + i * 3, 0.95, "fall"]); }
  }
  const dot = ([x, y, r]: (typeof dots)[number], i: number, cls?: string, delay?: number) =>
    <circle key={i} cx={x.toFixed(2)} cy={y.toFixed(2)} r={r} fill="currentColor" className={cls} style={delay === undefined ? undefined : { animationDelay: `${delay}ms` }} />;
  if (!live) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden className={cx("shrink-0", className)}>{dots.map((d, i) => dot(d, i))}</svg>
    );
  }
  const of = (m?: Move) => dots.map((d, i) => [d, i] as const).filter(([d]) => d[3] === m);
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden className={cx("shrink-0 overflow-visible", className)}>
      <g className="ar-sky-turn" style={{ transformOrigin: pivot }}>{of("turn").map(([d, i]) => dot(d, i))}</g>
      {of(undefined).map(([d, i]) => dot(d, i))}
      <g className="ar-sky-sway">{of("sway").map(([d, i]) => dot(d, i))}</g>
      <g className="ar-flicker">{of("flash").map(([d, i]) => dot(d, i))}</g>
      {of("fall").map(([d, i], k) => dot(d, i, "ar-sky-fall", -((k * 370) % 1500)))}
      {of("snow").map(([d, i], k) => dot(d, i, "ar-sky-snow", -(Math.floor(k / 5) * 680)))}
    </svg>
  );
}

const hour = (t: string) => t.slice(11, 13);
const dayName = (date: string, i: number) => (i === 0 ? "Heute" : i === 1 ? "Morgen" : new Date(`${date}T12:00:00`).toLocaleDateString("de-CH", { weekday: "short", day: "numeric", month: "numeric" }));
const time = (iso?: string) => (iso ? iso.slice(11, 16) : null);

/**
 * Wetter auf «Start»: die nächsten zwölf Stunden und fünf Tage. Niederschlag als Punktsäule,
 * Temperatur als Spanne über die ganze Woche, damit kalte Tage sofort auffallen.
 */
export function Wetter({ weather, error, now = new Date(), bare }: { weather: Weather | null; error?: string | null; now?: Date; /** Im Blatt: ohne eigenen Titel */ bare?: boolean }) {
  if (!weather) {
    return (
      <section aria-labelledby="wetter-h" className="min-w-0">
        <h2 id="wetter-h" className="text-[13.5px] font-semibold uppercase tracking-[0.08em] text-muted">Wetter</h2>
        <p className="mt-3 text-[14.5px] text-muted">{error ?? "Wird geladen …"}</p>
      </section>
    );
  }
  const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}T${String(now.getHours()).padStart(2, "0")}`;
  const from = Math.max(0, (weather.hours ?? []).findIndex((h) => h.time.slice(0, 13) >= stamp));
  const hours = (weather.hours ?? []).slice(from, from + 13);
  const maxMm = Math.max(1, ...hours.map((h) => h.precipMm));
  const days = weather.days.slice(0, 6);
  const lo = Math.min(...days.map((d) => d.tMin)), hi = Math.max(...days.map((d) => d.tMax));
  const span = Math.max(1, hi - lo);
  const today = days[0];
  return (
    <section aria-labelledby="wetter-h" className="ar-page min-w-0">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="wetter-h" className={cx("text-[13.5px] font-semibold uppercase tracking-[0.08em] text-muted", bare && "sr-only")}>Wetter</h2>
        {today?.sunrise && <p className="tnum font-mono text-[12px] text-muted">Sonne {time(today.sunrise)}–{time(today.sunset)}</p>}
      </div>
      {hours.length > 0 && (
        <div className="mt-3 overflow-x-auto [&::-webkit-scrollbar]:hidden">
          <ol className="grid min-w-[520px] grid-cols-[repeat(13,minmax(0,1fr))] border-t border-line pt-3" aria-label="Die nächsten zwölf Stunden">
            {hours.map((h, i) => {
              const dots = Math.min(6, Math.ceil((h.precipMm / maxMm) * 6 - 0.001));
              return (
                <li key={h.time} className="flex flex-col items-center gap-1.5 text-center">
                  <span className={cx("tnum font-mono text-[11.5px]", i === 0 ? "font-semibold text-ink" : "text-muted")}>{i === 0 ? "Jetzt" : hour(h.time)}</span>
                  <SkyGlyph sky={h.sky} night={!h.isDay} size={22} className={h.isDay ? "text-ink" : "text-muted"} />
                  <span className="tnum text-[13.5px] font-semibold">{Math.round(h.temp)}°</span>
                  <span className="flex h-8 flex-col-reverse items-center gap-[3px]" aria-label={h.precipMm > 0 ? `${h.precipMm.toFixed(1)} mm` : "trocken"}>
                    {Array.from({ length: Math.max(dots, 0) }, (_, k) => <span key={k} className="ar-dot h-[3px] w-[3px] rounded-full bg-primary" style={{ animationDelay: `${160 + i * 28 + k * 36}ms` }} />)}
                    {dots === 0 && <span className="h-[3px] w-[3px] rounded-full bg-line" />}
                  </span>
                  <span className="tnum text-[11px] text-muted">{h.precipChance != null && h.precipChance >= 20 ? `${h.precipChance}%` : " "}</span>
                </li>
              );
            })}
          </ol>
        </div>
      )}
      <ul className="mt-4 border-t border-line" aria-label="Die nächsten Tage">
        {days.map((d, i) => {
          const a = ((d.tMin - lo) / span) * 100, b = ((d.tMax - lo) / span) * 100;
          const zero = lo < 0 && hi > 0 ? ((0 - lo) / span) * 100 : null;
          return (
            <li key={d.date} className="grid grid-cols-[5.5rem_1.75rem_2.25rem_minmax(0,1fr)_2.25rem_4.5rem] items-center gap-2 border-b border-line py-2 text-[14.5px]">
              <span className={cx("truncate", i === 0 && "font-semibold")}>{dayName(d.date, i)}</span>
              <SkyGlyph sky={d.sky} size={22} />
              <span className="tnum text-right text-muted">{Math.round(d.tMin)}°</span>
              <span className="relative h-[5px]" aria-hidden>
                <span className="absolute inset-y-0 left-0 right-0 [background:radial-gradient(circle,var(--color-line)_1px,transparent_1.5px)_0_50%/6px_5px_repeat-x]" />
                {zero != null && <span className="absolute -top-1 bottom-[-4px] w-px bg-control" style={{ left: `${zero}%` }} />}
                <span className={cx("ar-grow-x absolute inset-y-0 rounded-full", d.tMin <= 0 ? "bg-control" : "bg-primary")} style={{ left: `${a}%`, width: `${Math.max(3, b - a)}%`, animationDelay: `${140 + i * 55}ms` }} />
              </span>
              <span className="tnum font-semibold">{Math.round(d.tMax)}°</span>
              <span className="tnum truncate text-right text-[12.5px] text-muted">
                {d.snowCm >= 0.5 ? `${Math.round(d.snowCm)} cm` : d.precipMm >= 0.2 ? `${d.precipMm.toFixed(d.precipMm < 10 ? 1 : 0)} mm` : skyLabel[d.sky] === "Sonnig" ? "trocken" : "–"}
              </span>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-[11.5px] text-muted">{WEATHER_ATTRIBUTION}</p>
    </section>
  );
}
