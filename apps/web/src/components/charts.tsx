"use client";
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import type { ReportDay } from "@a-real/domain";
import { cx } from "@/components/ui";

/**
 * Zeichnungen für den Bericht (ADR 0034): Punkte und feine Linien wie auf dem Arealplan, keine Diagramm-Bibliothek.
 * Jede Zeichnung baut sich einmal auf, von links nach rechts, und steht dann still. Farbe trägt nie allein:
 * die Werte stehen als Text daneben oder in der Ablesezeile.
 */

const reduced = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const delay = (ms: number): CSSProperties => ({ animationDelay: `${ms}ms` });

/** Zahl zählt vom letzten Wert zum neuen (Monatswechsel) statt zu springen. */
export function CountUp({ value }: { value: number }) {
  const [shown, setShown] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    const start = from.current;
    if (start === value) return;
    if (reduced()) { from.current = value; setShown(value); return; }
    const t0 = performance.now();
    const ms = 520;
    let raf = requestAnimationFrame(function step(t) {
      const p = Math.min(1, (t - t0) / ms);
      const v = Math.round(start + (value - start) * (1 - Math.pow(1 - p, 3)));
      from.current = v;
      setShown(v);
      if (p < 1) raf = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <span aria-hidden>{shown}</span>;
}

/** Die letzten Monate als kleine Säulen; der gewählte Monat trägt die Hauptfarbe. */
export function TrendBars({ values, labels, what }: { values: number[]; labels: string[]; what: string }) {
  const max = Math.max(1, ...values);
  const last = values.length - 1;
  return (
    <span role="img" aria-label={`${what}: ${values.map((v, i) => `${labels[i]} ${v}`).join(", ")}`} className="flex shrink-0 flex-col items-end gap-1.5">
      <span className="flex h-8 items-end gap-[3px]" aria-hidden>
        {values.map((v, i) => (
          <span key={i} title={`${labels[i]} ${v}`} style={{ height: v ? `${Math.max(14, (v / max) * 100)}%` : 3, ...delay(120 + i * 45) }}
            className={cx("w-[5px]", v ? "ar-grow-y rounded-[1.5px]" : "ar-dot mx-px !w-[3px] rounded-full", i === last ? "bg-primary" : "bg-control/55")} />
        ))}
      </span>
      {last > 0 && <span className="tnum font-mono text-[11px] leading-none text-muted" aria-hidden>{labels[last - 1]} {values[last - 1]}</span>}
    </span>
  );
}

const WEEKDAY = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
const ROWS = 4;

/**
 * Der Monat als Notenblatt: oben die offene Arbeit als Linie (Stand am Abend), darunter was neu kam und was erledigt wurde.
 * Mit Maus, Finger oder Pfeiltasten über die Tage fahren; die Ablesezeile nennt die Werte.
 */
export function Verlauf({ days, before, beforeLabel, monthShort, summary }: { days: ReportDay[]; /** Vormonat als feine Linie zum Vergleich. */ before?: ReportDay[]; beforeLabel?: string; monthShort: string; summary: string }) {
  const n = days.length;
  const past = days.filter((d) => !d.future);
  const k = past.length;
  const [idx, setIdx] = useState<number | null>(null);
  const plot = useRef<HTMLDivElement>(null);
  const ghost = (before ?? []).filter((d) => !d.future && d.day <= n);
  const showGhost = ghost.some((d) => (d.open ?? 0) > 0);
  const top = Math.max(4, Math.ceil(Math.max(0, ...past.map((d) => d.open ?? 0), ...(showGhost ? ghost.map((d) => d.open ?? 0) : [])) * 1.15));
  const unit = Math.max(1, Math.ceil(Math.max(0, ...days.map((d) => Math.max(d.created, d.completed))) / ROWS));
  const anyOverdue = past.some((d) => (d.overdue ?? 0) > 0);
  const y = (v: number) => 100 - (v / top) * 100;
  const step = (pick: (d: ReportDay) => number, list = past) => list.map((d, i) => `${i === 0 ? "M" : "V"}${i === 0 ? `0,${y(pick(d))}` : y(pick(d))} H${i + 1}`).join(" ");
  // Überfällig nur dort zeichnen, wo es etwas gibt: keine zweite Linie auf der Grundlinie
  const late = past.map((d, i) => ((d.overdue ?? 0) > 0 ? `M${i},${y(d.overdue ?? 0)} H${i + 1}${(past[i + 1]?.overdue ?? 0) > 0 ? ` V${y(past[i + 1]!.overdue ?? 0)}` : ""}` : "")).join(" ");
  const area = k ? `polygon(0% 100%, ${past.map((d, i) => `${(i / n) * 100}% ${y(d.open ?? 0)}%, ${((i + 1) / n) * 100}% ${y(d.open ?? 0)}%`).join(", ")}, ${(k / n) * 100}% 100%)` : undefined;
  const today = k > 0 && k < n ? k - 1 : null;

  const at = (e: PointerEvent) => {
    const r = plot.current?.getBoundingClientRect();
    if (!r || !k) return;
    setIdx(Math.max(0, Math.min(k - 1, Math.floor(((e.clientX - r.left) / r.width) * n))));
  };
  const key = (e: KeyboardEvent) => {
    if (!k) return;
    const move = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
    if (e.key === "Escape") setIdx(null);
    if (e.key === "Home") { e.preventDefault(); setIdx(0); }
    if (e.key === "End") { e.preventDefault(); setIdx(k - 1); }
    if (move) { e.preventDefault(); setIdx((i) => Math.max(0, Math.min(k - 1, (i ?? (move > 0 ? -1 : k)) + move))); }
  };
  const d = idx !== null ? days[idx] : undefined;
  const readout = d
    ? `${WEEKDAY[new Date(`${d.date}T12:00:00`).getDay()]} ${d.day}. ${monthShort} · ${d.created} neu · ${d.completed} erledigt · ${d.open ?? 0} offen${d.overdue ? `, ${d.overdue} überfällig` : ""}`
    : summary;

  // Als Werte und Funktionen, nicht als Komponenten: sonst bauen sich die Punkte bei jedem Ablesen neu auf
  const band = (
    <>
      <span aria-hidden className="pointer-events-none absolute inset-0 flex">{days.map((x) => <span key={x.day} className={cx("flex-1", x.weekend && "bg-surface-2/45")} />)}</span>
      <span aria-hidden className={cx("pointer-events-none absolute inset-y-0 left-0 bg-primary/[0.09] transition-[transform,opacity] duration-[140ms] ease-[var(--ar-easing)]", idx === null && "opacity-0")}
        style={{ width: `${100 / n}%`, transform: `translateX(${(idx ?? today ?? 0) * 100}%)` }} />
    </>
  );
  const lane = (label: string, h: string, children: ReactNode, note?: ReactNode) => (
    <div key={label} className="contents">
    <div className="flex flex-col gap-1 md:flex-row md:items-stretch md:gap-4">
      <p className="flex items-baseline gap-2 text-[12.5px] font-medium text-muted md:w-24 md:shrink-0 md:flex-col md:justify-end md:gap-0 md:pb-1">{label}{note && <span className="tnum font-mono text-[11px] font-normal">{note}</span>}</p>
      <div className={cx("relative min-w-0 flex-1 border-b border-line", h)}>{children}</div>
    </div>
    </div>
  );
  const dots = (pick: (x: ReportDay) => number, ring?: boolean) => (
    <span className="absolute inset-0 flex" aria-hidden>
      {days.map((x, i) => {
        const c = Math.min(ROWS, Math.ceil(pick(x) / unit));
        return (
          <span key={x.day} className="flex flex-1 flex-col-reverse items-center gap-[3px] pb-[3px]">
            {Array.from({ length: c }, (_, j) => (
              <span key={j} style={delay(260 + i * 16 + j * 40)} className={cx("ar-dot h-[6px] w-[6px] shrink-0 rounded-full md:h-[7px] md:w-[7px]", ring ? "border-[1.5px] border-primary" : "bg-primary")} />
            ))}
          </span>
        );
      })}
    </span>
  );

  return (
    <div>
      <p className="tnum mb-4 min-h-[1.5em] text-[13.5px] text-muted" aria-live="polite"><span className={cx(d && "font-medium text-ink")}>{readout}</span></p>
      <div role="group" tabIndex={0} aria-label="Verlauf Tag für Tag. Mit den Pfeiltasten von Tag zu Tag."
        className="flex touch-pan-y select-none flex-col gap-3 rounded-sm outline-offset-8"
        onPointerMove={at} onPointerDown={at} onPointerLeave={(e) => { if (e.pointerType === "mouse") setIdx(null); }} onBlur={() => setIdx(null)} onKeyDown={key}>
        {lane("Offen", "h-24 md:h-28", (
          <div ref={plot} className="absolute inset-0">
            {band}
            <span aria-hidden className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed border-line" />
            {showGhost && (
              <svg viewBox={`0 0 ${n} 100`} preserveAspectRatio="none" className="ar-page absolute inset-0 h-full w-full overflow-visible" aria-hidden>
                <path d={step((x) => x.open ?? 0, ghost)} fill="none" stroke="currentColor" strokeWidth={1} strokeLinejoin="round" vectorEffect="non-scaling-stroke" className="text-control" />
              </svg>
            )}
            {k > 0 && (
              <div className="ar-wipe absolute inset-0">
                <span aria-hidden className="ar-dotfill absolute inset-0 text-primary" style={{ clipPath: area }} />
                <svg viewBox={`0 0 ${n} 100`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
                  <path d={step((x) => x.open ?? 0)} fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinejoin="round" vectorEffect="non-scaling-stroke" className="text-primary" />
                  {anyOverdue && <path d={late} fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" strokeDasharray="1 4" strokeLinecap="round" vectorEffect="non-scaling-stroke" className="text-late" />}
                </svg>
              </div>
            )}
            {k > 0 && (() => {
              const p = days[idx ?? k - 1]!;
              const x = idx !== null ? idx + 0.5 : k;
              return (
                // Markierung über left/top statt translate einer vollbreiten Fläche: sonst ragt sie rechts aus der Seite und die Seite scrollt seitlich
                <span aria-hidden className="pointer-events-none absolute h-0 w-0 transition-[left,top] duration-120 ease-ar" style={{ left: `${(x / n) * 100}%`, top: `${y(p.open ?? 0)}%` }}>
                  <span className="absolute -left-[4.5px] -top-[4.5px] h-[9px] w-[9px] rounded-full bg-primary ring-2 ring-canvas" />
                  {today !== null && idx === null && <span className="ar-ping absolute -left-[4.5px] -top-[4.5px] h-[9px] w-[9px] rounded-full bg-primary" />}
                </span>
              );
            })()}
          </div>
        ), `bis ${top}`)}
        {lane("Neu", "h-12", <>{band}{dots((x) => x.created, true)}</>)}
        {lane("Erledigt", "h-12", <>{band}{dots((x) => x.completed)}</>)}
        <div className="flex md:gap-4" aria-hidden>
          <span className="hidden md:block md:w-24 md:shrink-0" />
          <div className="relative h-5 min-w-0 flex-1">
            {days.filter((x) => x.day === 1 || x.day % 5 === 0).filter((x) => today === null || Math.abs(x.day - 1 - today) > 1).map((x) => (
              <span key={x.day} className="tnum absolute top-0 -translate-x-1/2 font-mono text-[11px] text-muted" style={{ left: `${((x.day - 0.5) / n) * 100}%` }}>{x.day}</span>
            ))}
            {today !== null && <span className="absolute top-0 -translate-x-1/2 whitespace-nowrap font-mono text-[11px] font-medium text-ink" style={{ left: `${((today + 0.5) / n) * 100}%` }}>heute</span>}
          </div>
        </div>
      </div>
      <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[12.5px] text-muted">
        <Key><span className="h-[7px] w-[7px] rounded-full border-[1.5px] border-primary" />neu</Key>
        <Key><span className="h-[7px] w-[7px] rounded-full bg-primary" />erledigt</Key>
        {anyOverdue && <Key><span className="w-4 border-t-2 border-dotted border-late" />davon überfällig</Key>}
        {showGhost && <Key><span className="w-4 border-t border-control" />{beforeLabel ?? "Vormonat"}</Key>}
        {unit > 1 && <span>1 Punkt = {unit} Aufträge</span>}
      </p>
    </div>
  );
}
const Key = ({ children }: { children: ReactNode }) => <span className="inline-flex items-center gap-1.5">{children}</span>;

/** Balken, der von links wächst. */
export function GrowBar({ n, max, i = 0, tone = "primary", className }: { n: number; max: number; i?: number; tone?: "primary" | "danger"; className?: string }) {
  return (
    <span className={cx("h-1.5 overflow-hidden rounded-full bg-surface-2", className)} aria-hidden>
      <span className={cx("ar-grow-x block h-full rounded-full", tone === "danger" ? "bg-danger" : "bg-primary")} style={{ width: `${Math.max(6, (n / Math.max(1, max)) * 100)}%`, ...delay(120 + i * 60) }} />
    </span>
  );
}

/** Anteile als ein Streifen mit Legende (Meldungen nach Art). */
export function Anteile({ parts }: { parts: { key: string; label: string; count: number; cls: string }[] }) {
  // Eine einzige Art sagt nichts aus: erst ab zwei Arten zeigen
  if (parts.length < 2) return null;
  return (
    <div className="mb-4 px-3">
      <span className="ar-grow-x flex h-1.5 gap-[2px] overflow-hidden rounded-full" aria-hidden>
        {parts.map((p) => <span key={p.key} className={cx("h-full first:rounded-l-full last:rounded-r-full", p.cls)} style={{ flexGrow: p.count }} />)}
      </span>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[12.5px] text-muted">
        {parts.map((p) => <li key={p.key} className="inline-flex items-center gap-1.5"><span className={cx("h-[7px] w-[7px] rounded-full", p.cls)} aria-hidden />{p.label} <span className="tnum font-semibold text-ink">{p.count}</span></li>)}
      </ul>
    </div>
  );
}

/** Takt eines Monats: jeder Tag ein feiner Punkt, jeder Durchgang ein voller. Mängel in der Gefahrenfarbe. */
export function Takt({ days, marks, label }: { days: ReportDay[]; marks: { day: number; defects: number }[]; label: string }) {
  const by = new Map(marks.map((m) => [m.day, m]));
  return (
    <span role="img" aria-label={label} className="flex h-4 items-center">
      {days.map((d, i) => {
        const m = by.get(d.day);
        return (
          <span key={d.day} className="grid flex-1 place-items-center" aria-hidden>
            {m ? <span style={delay(160 + i * 14)} className={cx("ar-dot h-[6px] w-[6px] rounded-full", m.defects ? "bg-danger" : "bg-primary")} />
              : <span className={cx("h-[2px] w-[2px] rounded-full", d.future ? "bg-line" : "bg-control")} />}
          </span>
        );
      })}
    </span>
  );
}

/** Verbrauch der letzten Monate als kleine Säulen (Zähler). */
export function MiniUse({ values, labels, unit }: { values: (number | null)[]; labels: string[]; unit: string }) {
  if (values.every((v) => v === null)) return null;
  const max = Math.max(1, ...values.map((v) => v ?? 0));
  const last = values.length - 1;
  return (
    <span role="img" aria-label={`Verbrauch: ${values.map((v, i) => `${labels[i]} ${v ?? "kein Wert"}${v !== null && unit ? ` ${unit}` : ""}`).join(", ")}`} className="hidden h-6 shrink-0 items-end gap-[3px] sm:flex">
      {values.map((v, i) => (
        <span key={i} title={`${labels[i]} ${v ?? "–"}`} style={{ height: v ? `${Math.max(14, (v / max) * 100)}%` : 3, ...delay(120 + i * 45) }}
          className={cx("w-[5px]", v ? "ar-grow-y rounded-[1.5px]" : "ar-dot mx-px !w-[3px] rounded-full", i === last ? "bg-primary" : "bg-control/55")} />
      ))}
    </span>
  );
}
