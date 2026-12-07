"use client";
import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { conditionLabel, priorityLabel, statusLabel, type Condition, type Priority, type TaskStatus } from "@a-real/domain";
import { useApp } from "@/lib/app";
import { Szene, type Motiv } from "./szene";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

/* ── Icons: a—real Sprite, 24 × 24, Strich 1.8, currentColor ───────────────── */
export type IconName =
  | "overview" | "areal" | "building" | "room" | "calendar" | "clock" | "work-order" | "checklist" | "maintenance"
  | "inspection" | "playground" | "inventory" | "equipment" | "key" | "grounds" | "cleaning" | "rounds" | "message" | "phone"
  | "alert" | "notification" | "users" | "user" | "report" | "export" | "camera" | "qr" | "pin" | "search" | "settings"
  | "check" | "plus" | "close" | "arrow-right" | "chevron-right" | "menu" | "more" | "filter" | "edit" | "offline" | "sync" | "trash"
  // System 2.1 (Audit 1.18): eigene Zeichen statt umgedeutete
  | "arrow-left" | "repeat" | "undo" | "logout" | "snow" | "tasks";

export function Icon({ name, size = 24, className, label }: { name: IconName; size?: 16 | 20 | 22 | 24; className?: string; label?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={cx("shrink-0", className)} aria-hidden={label ? undefined : true} role={label ? "img" : undefined} aria-label={label}>
      <use href={`/brand/icons/sprite.svg#icon-${name}`} />
    </svg>
  );
}

/* ── Buttons ───────────────────────────────────────────────────────────────── */
type Variant = "primary" | "secondary" | "danger" | "quiet";
const variants: Record<Variant, string> = {
  primary: "bg-primary text-on-primary hover:bg-primary-hover",
  secondary: "bg-surface text-ink border border-control hover:bg-selected",
  danger: "bg-surface text-danger border border-danger hover:bg-danger-soft",
  quiet: "text-ink hover:bg-selected",
};
const btn = "inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-5 text-body font-semibold transition-colors duration-120 ease-ar disabled:pointer-events-none disabled:opacity-45";

export function Button({ variant = "secondary", className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return <button type="button" {...p} className={cx(btn, variants[variant], className)} />;
}
export function LinkButton({ href, variant = "secondary", children, className }: { href: string; variant?: Variant; children: ReactNode; className?: string }) {
  return <Link href={href} className={cx(btn, variants[variant], className)}>{children}</Link>;
}
/** Icon-Button: immer mit zugänglichem Namen, 48 × 48. */
export function IconButton({ icon, label, onClick, className }: { icon: IconName; label: string; onClick(): void; className?: string }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick}
      className={cx("inline-grid h-12 w-12 shrink-0 place-items-center rounded-full text-muted transition-colors duration-120 hover:bg-selected hover:text-ink", className)}>
      <Icon name={icon} size={20} />
    </button>
  );
}

/* ── Status: immer Text plus Icon, nie nur Farbe ──────────────────────────── */
type Tone = "success" | "warning" | "danger" | "muted" | "ink";
const tones: Record<Tone, [text: string, icon: string]> = {
  success: ["text-ink", "text-success"], warning: ["text-ink", "text-warning"], danger: ["font-semibold text-danger", "text-danger"],
  muted: ["text-muted", "text-muted"], ink: ["text-ink", "text-muted"],
};
/** Zustand: Zeichen und Wort, ohne Rahmen und Fläche. Pillen sind Aktionen vorbehalten (ADR 0016). */
export function Pill({ tone, icon, children }: { tone: Tone; icon: IconName; children: ReactNode }) {
  return (
    <span className={cx("inline-flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap text-small", tones[tone][0])}>
      <Icon name={icon} size={16} className={tones[tone][1]} />{children}
    </span>
  );
}
const statusTone: Record<TaskStatus, [Tone, IconName]> = {
  open: ["warning", "work-order"], assigned: ["ink", "user"], inProgress: ["ink", "maintenance"], blocked: ["danger", "alert"],
  review: ["warning", "inspection"], completed: ["success", "check"], cancelled: ["muted", "close"],
};
export function StatusPill({ status }: { status: TaskStatus }) {
  const [tone, icon] = statusTone[status];
  return <Pill tone={tone} icon={icon}>{statusLabel[status]}</Pill>;
}
export function PriorityPill({ priority }: { priority: Priority }) {
  if (priority === "low" || priority === "normal") return null;
  return <Pill tone={priority === "critical" ? "danger" : "warning"} icon="alert">{priorityLabel[priority]}</Pill>;
}
export function ConditionPill({ condition }: { condition: Condition }) {
  const tone = ({ unknown: "muted", good: "success", fair: "warning", poor: "warning", unsafe: "danger" } as const)[condition];
  const icon: IconName = condition === "unknown" ? "inspection" : condition === "good" ? "check" : "alert";
  return <Pill tone={tone} icon={icon}>{conditionLabel[condition]}</Pill>;
}
/** Überfällig: Datum mit Fliederpunkt, kein Alarm. Rot bleibt der Gefahr vorbehalten. */
export function DuePill({ label }: { label: string }) {
  return <span className="inline-flex h-7 shrink-0 items-center gap-2 text-meta font-medium text-ink"><LateDot />{label}</span>;
}
export function LateDot() {
  return <span className="h-2 w-2 shrink-0 rounded-full bg-late" aria-hidden />;
}
/** Ortsnummer als fester Baustein. */
export function Code({ children, on }: { children: ReactNode; on?: boolean }) {
  return <span className={cx("shrink-0 rounded-sm px-2.5 py-1.5 font-mono text-small leading-none", on ? "bg-lime text-on-lime" : "bg-surface-2 text-ink")}>{children}</span>;
}

/* ── Seitenaufbau ─────────────────────────────────────────────────────────── */
export function PageHeader({ title, eyebrow, children }: { title: string; eyebrow?: ReactNode; children?: ReactNode }) {
  return (
    <header className="mb-5 flex flex-wrap items-end justify-between gap-3 md:mb-6">
      <div className="min-w-0">
        {/* Zeile über dem Titel immer da (ADR 0032): Seitenwechsel springen nicht */}
        <p className="min-h-[1.45em] text-meta font-medium text-muted md:mb-1 md:text-small" aria-hidden={eyebrow ? undefined : true}>{eyebrow ?? "\u00a0"}</p>
        <h1 className="font-display text-h2 font-normal leading-[1.02] tracking-[-0.035em] md:text-h1">{title}</h1>
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}
export function Section({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="mb-8">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="font-display text-title font-medium leading-tight tracking-[-0.02em]">{title}</h2>
        {aside && <span className="tnum text-small text-muted">{aside}</span>}
      </div>
      {children}
    </section>
  );
}
/** Verweis neben einem Abschnittstitel: «Nachweis ›», «+ Erfassen». Immer gleich, immer 44 px hoch. */
export const asideLink = "inline-flex min-h-11 shrink-0 items-center gap-1 whitespace-nowrap text-small font-semibold text-ink underline-offset-4 hover:underline";
/** Liste auf Papier: Linien nur zwischen den Einträgen, kein Kasten. */
export const listCls = "divide-y divide-line border-y border-line";
export function List({ children, label }: { children: ReactNode; label?: string }) {
  return <ul aria-label={label} className="divide-y divide-line border-y border-line">{children}</ul>;
}
export function RowLink({ href, title, meta, lead, children, current, compact }: { href: string; title: string; meta?: ReactNode; lead?: ReactNode; children?: ReactNode; current?: boolean; compact?: boolean }) {
  return (
    <li className={cx(current && "bg-selected")}>
      <Link href={href} aria-current={current || undefined} scroll={!compact} className="group flex min-h-16 items-center gap-3 px-4 py-3 transition-colors duration-120 hover:bg-selected">
        {lead}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-body font-semibold">{title}</span>
          {meta && <span className="block truncate text-small text-muted">{meta}</span>}
        </span>
        <span className={cx("hidden flex-wrap justify-end gap-1.5", !compact && "sm:flex")}>{children}</span>
        <Icon name="chevron-right" size={20} className="text-muted transition-transform duration-120 group-hover:translate-x-0.5" />
      </Link>
      {children && <span className={cx("flex flex-wrap gap-1.5 px-4 pb-3", !compact && "sm:hidden")}>{children}</span>}
    </li>
  );
}

/** Leerzustand: kurze Aussage, eine Brand-Form, nächste Aktion. */
export function Empty({ title, children, action, shape = "07-zone", art }: { title: string; children?: ReactNode; action?: ReactNode; shape?: "01-footprint" | "03-steps" | "06-route" | "07-zone" | "02-corner"; /** Szene statt Form: für ganze leere Seiten und Fehler. */ art?: Motiv }) {
  if (art) {
    return (
      <div className="ar-in flex flex-col items-center px-4 py-10 text-center">
        <Szene motiv={art} className="mb-4" />
        <p className="font-display text-h2 leading-tight tracking-[-0.02em]">{title}</p>
        {children && <div className="mt-2 max-w-md text-body text-muted">{children}</div>}
        {action && <div className="mt-5">{action}</div>}
      </div>
    );
  }
  return (
    <div className="flex items-start gap-4 rounded-lg bg-surface p-5">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/brand/shapes/${shape}-ground.svg`} alt="" width={40} height={40} className="mt-0.5 shrink-0 opacity-90" />
      <div className="min-w-0">
        <p className="font-semibold">{title}</p>
        {children && <div className="mt-1 max-w-prose text-body text-muted">{children}</div>}
        {action && <div className="mt-4">{action}</div>}
      </div>
    </div>
  );
}
export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("rounded-lg bg-surface p-4 md:p-6", className)}>{children}</div>;
}
export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string | null; children: ReactNode }) {
  return (
    <label className="mb-5 block">
      <span className="mb-1.5 block text-small font-medium">{label}</span>
      {children}
      {hint && !error && <span className="mt-1.5 block text-meta text-muted">{hint}</span>}
      {error && <span role="alert" className="mt-1.5 block text-small font-medium text-danger">{error}</span>}
    </label>
  );
}
/** Textfeld. Fokus wie bei Datum, Zeit und Auswahl (ADR 0036): Rahmen in der Hauptfarbe mit weichem Ring statt Umriss. */
export const inputCls = "block min-h-12 w-full rounded-md border border-control bg-surface px-3 py-2.5 text-lead text-ink placeholder:text-muted transition-[border-color,box-shadow] duration-120 ease-[var(--ar-easing)] hover:border-ink/60 focus:border-primary focus:shadow-[0_0_0_3px_color-mix(in_srgb,var(--ar-ui-primary)_16%,transparent)] focus-visible:outline-none aria-[invalid=true]:border-danger";

export function Notice({ tone = "info", children }: { tone?: "info" | "danger" | "warning"; children: ReactNode }) {
  const t = { info: ["border-l-info", "sync"], danger: ["border-l-danger", "alert"], warning: ["border-l-warning", "alert"] } as const;
  const [border, icon] = t[tone];
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={cx("mb-5 flex gap-3 rounded-md border border-l-4 border-line bg-surface px-4 py-3 text-body", border)}>
      <Icon name={icon} size={20} className={tone === "info" ? "mt-0.5 text-info" : tone === "danger" ? "mt-0.5 text-danger" : "mt-0.5 text-warning"} />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** Segmentierte Auswahl für Filter und Ansichten. */
const lastMark = new Map<string, { x: number; w: number }>();

/**
 * Umschalter mit gleitender Markierung (ADR 0029): die Markierung wandert zur Wahl, statt umzuspringen.
 * tone «stage» für die tiefgrüne Fläche oben.
 */
export function Segmented<T extends string>({ label, value, options, onChange, hrefFor, tone = "paper", size = "md", fill = false }: {
  label: string; value: T; options: readonly (readonly [T, ReactNode])[]; onChange?(v: T): void; hrefFor?(v: T): string; tone?: "paper" | "stage"; size?: "sm" | "md";
  /** Am Handy über die ganze Breite, alle Reiter gleich breit: nichts wird abgeschnitten, nichts muss geschoben werden. */
  fill?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  // Letzte Lage pro Umschalter: nach einem Seitenwechsel startet die Markierung dort und gleitet zur neuen Wahl
  const [mark, setMark] = useState<{ x: number; w: number } | null>(() => lastMark.get(label) ?? null);
  useLayoutEffect(() => {
    const el = box.current?.querySelector<HTMLElement>("[aria-selected=true]");
    const measure = () => { if (el) { const m = { x: el.offsetLeft, w: el.offsetWidth }; lastMark.set(label, m); setMark(m); } };
    const raf = requestAnimationFrame(measure);
    if (!el || typeof ResizeObserver === "undefined") return () => cancelAnimationFrame(raf);
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, [value, options.length, label]);
  const stage = tone === "stage";
  const cls = (on: boolean) => cx("relative z-10 inline-flex items-center gap-1.5 whitespace-nowrap rounded-full font-semibold transition-colors duration-200",
    size === "sm" ? "min-h-9 px-3.5 text-small" : "min-h-10 px-4 text-small", fill && "max-sm:flex-1 max-sm:justify-center max-sm:px-1",
    on ? (stage ? "text-on-lime" : "text-on-primary") : stage ? "text-stage-muted hover:text-stage-text" : "text-muted hover:text-ink",
    on && !mark && (stage ? "bg-lime" : "bg-primary"));
  return (
    <div ref={box} role="tablist" aria-label={label} className={cx("relative shrink-0 rounded-full border p-0.5", fill ? "flex w-full gap-0 sm:inline-flex sm:w-auto sm:gap-1" : "inline-flex gap-1", stage ? "border-stage-line" : "border-control bg-surface")}>
      {mark && <span aria-hidden className={cx("absolute inset-y-0.5 left-0 rounded-full transition-[transform,width] duration-320 ease-[var(--ar-easing)]", stage ? "bg-lime" : "bg-primary")} style={{ width: mark.w, transform: `translateX(${mark.x}px)` }} />}
      {options.map(([v, l]) => hrefFor
        ? <Link key={v} role="tab" aria-selected={value === v} href={hrefFor(v)} scroll={false} className={cls(value === v)}>{l}</Link>
        : <button key={v} role="tab" type="button" aria-selected={value === v} onClick={() => onChange?.(v)} className={cls(value === v)}>{l}</button>)}
    </div>
  );
}

/** Zähler in Tabs und Listen: ruhig, tabellarisch, nie nur Farbe. */
export function Count({ n }: { n: number }) {
  if (!n) return null;
  return <span className="tnum grid h-5 min-w-5 place-items-center rounded-full bg-surface-2 px-1.5 text-micro font-semibold text-ink in-aria-selected:bg-white/20 in-aria-selected:text-on-primary dark:in-aria-selected:bg-black/15">{n}</span>;
}

/** Ladezustand im Zeilenformat: hält den Platz, nichts springt, wenn die Daten da sind. */
export function Loading() {
  return (
    <div aria-busy="true" aria-label="Lädt" className="border-y border-line motion-safe:animate-pulse">
      {[72, 56, 64].map((w) => (
        <div key={w} className="flex min-h-14 items-center gap-3 border-t border-line px-4 first:border-t-0">
          <span className="h-3 w-12 rounded-sm bg-surface-2" />
          <span className="flex-1"><span className="block h-3.5 rounded-sm bg-surface-2" style={{ width: `${w}%` }} /><span className="mt-2 block h-3 w-1/3 rounded-sm bg-surface-2" /></span>
        </div>
      ))}
    </div>
  );
}

/** Zeigt ein lokal gespeichertes Foto. */
export function Photo({ id, alt }: { id: string; alt: string }) {
  const { repo } = useApp();
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let u: string | null = null;
    let alive = true;
    repo.photo(id).then((b) => { if (b && alive) { u = URL.createObjectURL(b); setUrl(u); } });
    return () => { alive = false; if (u) URL.revokeObjectURL(u); };
  }, [repo, id]);
  if (!url) return <div className="h-24 w-32 rounded-md bg-stage-text dark:bg-surface-2" aria-label="Foto lädt" />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt={alt} className="h-24 w-32 rounded-md border border-line object-cover" />;
}

/** Zurück in die übergeordnete Liste; Kontext bleibt sichtbar. */
export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="-ml-2 mb-0.5 inline-flex min-h-11 items-center gap-1 rounded-md px-2 text-small font-medium text-muted hover:bg-selected hover:text-ink">
      <Icon name="arrow-left" size={20} />{children}
    </Link>
  );
}

/** Fakten als Begriff/Wert-Paare. */
export function Facts({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-3 md:gap-y-4 lg:grid-cols-3">
      {items.map(([k, v]) => (
        <div key={k} className="min-w-0">
          <dt className="text-meta font-medium text-muted">{k}</dt>
          <dd className="mt-0.5 font-semibold">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Chronologischer Verlauf mit Autor und Zeitpunkt. */
export function Timeline({ items, empty }: { items: { id: string; title: ReactNode; meta: string; note?: string | null }[]; empty: string }) {
  if (!items.length) return <p className="text-body text-muted">{empty}</p>;
  return (
    <ol className="relative ml-1.5 border-l-2 border-line">
      {items.map((e) => (
        <li key={e.id} className="relative pb-5 pl-5 last:pb-0">
          <span className="absolute -left-[7px] top-1.5 h-3 w-3 rounded-full border-2 border-stage bg-surface" aria-hidden />
          <p className="font-semibold">{e.title}</p>
          <p className="text-small text-muted">{e.meta}</p>
          {e.note && <p className="mt-1 text-body">{e.note}</p>}
        </li>
      ))}
    </ol>
  );
}
