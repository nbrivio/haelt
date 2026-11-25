"use client";
import Link from "next/link";
import { controlKindLabel, dueState, intervalLabel, type ControlPlan, type DueState, type Location } from "@a-real/domain";
import { fmtWhen, locationCode, locationPath } from "@/lib/format";
import { cx, Icon, type IconName } from "./ui";

export const kindIcon: Record<ControlPlan["kind"], IconName> = {
  playground: "playground", safety: "inspection", fire: "alert", technical: "maintenance", grounds: "grounds", cleaning: "cleaning",
};
export const dueText = (p: ControlPlan, s: DueState) =>
  s === "overdue" ? `Überfällig seit ${fmtWhen(p.nextDueAt)}` : s === "today" ? "Heute fällig" : `Fällig ${fmtWhen(p.nextDueAt)}`;

/** Eine Kontrolle in der Liste: was, wo, wie oft, wann fällig, und direkt starten. */
export function ControlRow({ plan, locations, canRun, compact }: { plan: ControlPlan; locations: Location[]; canRun: boolean; compact?: boolean }) {
  const s = dueState(plan.nextDueAt);
  const urgent = s === "overdue" || s === "today";
  return (
    <li className="flex items-center gap-3 border-t border-line px-4 py-3 first:border-t-0">
      <span className={cx("grid h-10 w-10 shrink-0 place-items-center rounded-full", urgent ? "bg-ground text-growth" : "bg-surface-2 text-ink")}><Icon name={kindIcon[plan.kind]} size={20} /></span>
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 font-semibold leading-snug">{plan.name}</span>
        <span className="block truncate text-[13px] text-muted">
          <span className={cx(s === "overdue" && "font-semibold text-danger", s === "today" && "font-semibold text-ink")}>{dueText(plan, s)}</span>
          {!compact && <> · <span className="font-mono">{locationCode(plan.locationId, locations)}</span> {locationPath(plan.locationId, locations)} · {intervalLabel(plan.intervalDays)}</>}
          {compact && <> · {locationPath(plan.locationId, locations)}</>}
        </span>
      </span>
      {canRun && (
        <Link href={`/kontrollen/durchfuehren?id=${plan.id}`}
          className={cx("inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-4 text-[14px] font-semibold transition-colors duration-[120ms]", urgent ? "bg-ground text-concrete hover:bg-[#2a312e] dark:hover:bg-[#d4e87a]" : "border border-control hover:bg-selected")}>
          Starten<Icon name="arrow-right" size={16} />
        </Link>
      )}
    </li>
  );
}

export const kindName = (k: ControlPlan["kind"]) => controlKindLabel[k];
