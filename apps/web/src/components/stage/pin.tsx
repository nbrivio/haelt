"use client";
import type { ArealElement } from "@/lib/areal";
import { toneOf } from "@/lib/areal";
import { cx, Icon } from "@/components/ui";

/** Markierung über einem Gebäude: Code, Name bei Auswahl, Stand als Zahl plus Icon. */
export function Pin({ el, selected, onSelect, stem = 28, free }: { el: ArealElement; selected: boolean; onSelect(): void; stem?: number; free?: boolean }) {
  const tone = toneOf(el.status);
  const count = el.status.open;
  const badge = tone === "danger" ? "bg-danger text-white" : tone === "warning" ? "bg-signal text-ground" : tone === "open" ? "bg-growth text-ground" : "bg-concrete text-muted";
  const label = `${el.name}, ${el.code}: ${count ? `${count} offen${el.status.critical ? `, ${el.status.critical} kritisch` : ""}${el.status.overdue ? `, ${el.status.overdue} überfällig` : ""}` : "nichts offen"}`;
  return (
    <div className={cx("pointer-events-none flex flex-col items-center", !free && "-translate-x-1/2 -translate-y-full")}>
      <button type="button" onClick={(e) => { e.stopPropagation(); onSelect(); }} aria-label={label} aria-pressed={selected}
        className={cx("pointer-events-auto flex h-9 items-center gap-2 whitespace-nowrap rounded-full pl-3 pr-1 shadow-[0_6px_18px_rgb(22_27_25/0.22)] transition-all duration-[200ms] ease-ar hover:scale-[1.04]",
          selected ? "bg-growth text-ground ring-2 ring-ground" : "bg-surface text-ink ring-1 ring-ground/10")}>
        <span className="font-mono text-[13px] font-medium">{el.code}</span>
        {selected && <span className="max-w-44 truncate text-[13px] font-semibold">{el.name}</span>}
        <span className={cx("tnum flex h-7 min-w-7 items-center justify-center gap-0.5 rounded-full px-1.5 text-[13px] font-semibold", selected && tone === "ok" ? "bg-ground/10 text-ground" : badge)}>
          {tone === "ok" ? <Icon name="check" size={16} /> : <>{tone === "danger" && <Icon name="alert" size={16} />}{count}</>}
        </span>
      </button>
      <span className={cx("w-[2px]", selected ? "bg-ground" : "bg-surface/90")} style={{ height: stem }} />
      <span className="h-2 w-2 rounded-full border-2 border-surface bg-ground" />
    </div>
  );
}
