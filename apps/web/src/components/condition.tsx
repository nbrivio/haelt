"use client";
import { useId } from "react";
import { conditionLabel, type Condition } from "@a-real/domain";
import { cx, Icon, type IconName } from "./ui";

const meta: Record<Condition, { icon: IconName; hint: string; on: string }> = {
  good: { icon: "check", hint: "Keine Mängel", on: "border-success bg-[#e7f1ea] dark:bg-[#1d3326] text-success" },
  fair: { icon: "inspection", hint: "Gebrauchsspuren", on: "border-warning bg-[#eef5d6] dark:bg-[#27321a] text-warning" },
  poor: { icon: "alert", hint: "Reparatur nötig", on: "border-warning bg-[#eef5d6] dark:bg-[#27321a] text-warning" },
  unsafe: { icon: "alert", hint: "Nicht benutzen", on: "border-danger bg-[#fbeeee] dark:bg-[#3a2222] text-danger" },
  unknown: { icon: "inspection", hint: "Noch offen", on: "border-ground bg-selected text-ink" },
};

/** Zustand mit einem Tipp wählen: grosse Kacheln, Text plus Symbol, nie nur Farbe. */
export function ConditionPicker({ value, onChange, withUnknown = false, label = "Zustand", disabled }: {
  value: Condition | null; onChange(c: Condition): void; withUnknown?: boolean; label?: string; disabled?: boolean;
}) {
  const name = useId();
  const options: Condition[] = withUnknown ? ["good", "fair", "poor", "unsafe", "unknown"] : ["good", "fair", "poor", "unsafe"];
  return (
    <fieldset className="mb-5" disabled={disabled}>
      <legend className="mb-1.5 text-[14px] font-medium">{label}</legend>
      <div className={cx("grid gap-2", withUnknown ? "grid-cols-2 sm:grid-cols-5" : "grid-cols-2 sm:grid-cols-4")}>
        {options.map((c) => {
          const m = meta[c];
          const on = value === c;
          return (
            <label key={c} className={cx("relative flex min-h-16 cursor-pointer flex-col justify-center gap-0.5 rounded-md border-2 px-3 py-2 transition-colors duration-[120ms] has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--ar-ui-focus)]",
              on ? m.on : "border-line bg-surface text-ink hover:border-control hover:bg-selected", disabled && "cursor-not-allowed opacity-50")}>
              <input type="radio" name={name} value={c} checked={on} onChange={() => onChange(c)} className="sr-only" />
              <span className="flex items-center gap-1.5 font-semibold"><Icon name={m.icon} size={20} />{conditionLabel[c]}</span>
              <span className={cx("text-[13px]", on ? "" : "text-muted")}>{m.hint}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
