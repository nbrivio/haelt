"use client";
import { useId } from "react";
import { conditionLabel, type Condition } from "@a-real/domain";
import { cx, Icon, type IconName } from "./ui";
import { Tick } from "./motion";

/** Vier Farbkacheln wie beim Melden (ADR 0016). Die Farbe ordnet, das Wort entscheidet. */
const meta: Record<Condition, { icon: IconName; hint: string; cls: string }> = {
  good: { icon: "check", hint: "Keine Mängel", cls: "bg-mint" },
  fair: { icon: "inspection", hint: "Gebrauchsspuren", cls: "bg-sage" },
  poor: { icon: "maintenance", hint: "Reparatur nötig", cls: "bg-lime" },
  unsafe: { icon: "alert", hint: "Nicht benutzen", cls: "bg-hazard" },
  unknown: { icon: "inspection", hint: "Noch offen", cls: "bg-surface-2" },
};

/** Zustand mit einem Tipp wählen: grosse Kacheln, Text plus Symbol, nie nur Farbe. */
export function ConditionPicker({ value, onChange, withUnknown = false, label = "Zustand", disabled }: {
  value: Condition | null; onChange(c: Condition): void; withUnknown?: boolean; label?: string; disabled?: boolean;
}) {
  const name = useId();
  const options: Condition[] = withUnknown ? ["good", "fair", "poor", "unsafe", "unknown"] : ["good", "fair", "poor", "unsafe"];
  return (
    <fieldset className="mb-5" disabled={disabled}>
      <legend className="mb-1.5 text-[13.5px] font-medium">{label}</legend>
      <div className={cx("grid gap-2", withUnknown ? "grid-cols-2 sm:grid-cols-5" : "grid-cols-2 sm:grid-cols-4")}>
        {options.map((c) => {
          const m = meta[c];
          const on = value === c;
          return (
            <label key={c} className={cx("relative flex min-h-28 cursor-pointer flex-col items-start justify-between rounded-lg p-4 text-[#0A2724] ring-inset ring-[#0A2724] transition-[opacity,box-shadow,transform] duration-[180ms] ease-[var(--ar-easing)] active:scale-[0.97] has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--ar-ui-focus)]",
              m.cls, c === "unknown" && "dark:text-stage-text", value && !on && "opacity-45", on ? "ring-[3px]" : "ring-0", disabled && "cursor-not-allowed opacity-50")}>
              <input type="radio" name={name} value={c} checked={on} onChange={() => onChange(c)} className="sr-only" />
              <Icon name={m.icon} />
              {on && <span className="ar-pop absolute right-3 top-3 grid h-6 w-6 place-items-center rounded-full bg-[#0A2724] text-white"><Tick size={16} delay={60} /></span>}
              <span>
                <span className="block font-display text-[19px] font-medium leading-tight tracking-[-0.02em]">{conditionLabel[c]}</span>
                <span className="mt-0.5 block text-[12.5px]">{m.hint}</span>
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
