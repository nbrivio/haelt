"use client";
import Link from "next/link";
import { controlKindLabel, dueState, intervalLabel, type ControlPlan, type DueState, type Location } from "@a-real/domain";
import { fmtWhen, locationCode, locationPath } from "@/lib/format";
import { cx, Icon, LateDot, type IconName } from "./ui";

export const kindIcon: Record<ControlPlan["kind"], IconName> = {
  playground: "playground", safety: "inspection", fire: "alert", technical: "maintenance", grounds: "grounds", cleaning: "cleaning",
  rounds: "rounds", winter: "grounds", meter: "report", work: "work-order",
};
export const dueText = (p: ControlPlan, s: DueState) =>
  s === "overdue" ? `Überfällig seit ${fmtWhen(p.nextDueAt)}` : s === "today" ? "Heute fällig" : `Fällig ${fmtWhen(p.nextDueAt)}`;

/** Eine Kontrolle in der Liste: Ortsnummer, Name, Fälligkeit, Starten. Überfällig ist ein Datum mit Fliederpunkt. */
export function ControlRow({ plan, locations, canRun, compact }: { plan: ControlPlan; locations: Location[]; canRun: boolean; compact?: boolean }) {
  const s = dueState(plan.nextDueAt);
  const urgent = s === "overdue" || s === "today";
  const when = s === "overdue" ? `fällig seit ${fmtWhen(plan.nextDueAt)}` : s === "today" ? "heute fällig" : `fällig ${fmtWhen(plan.nextDueAt)}`;
  return (
    <li className="flex items-center gap-3 px-3 py-4">
      <span className="min-w-0 flex-1">
        <span className="block text-[16px] font-semibold leading-snug">{plan.name}</span>
        <span className="mt-1 block text-[13.5px] text-muted"><span className="font-mono">{locationCode(plan.locationId, locations)}</span> · {locationPath(plan.locationId, locations)}{!compact && <> · {intervalLabel(plan.intervalDays)}</>}</span>
        <span className={cx("mt-1 flex items-center gap-2 text-[13.5px]", urgent ? "text-ink" : "text-muted")}>{s === "overdue" && <LateDot />}{when}</span>
      </span>
      {canRun && (
        <Link href={`/kontrollen/durchfuehren?id=${plan.id}`}
          className={cx("inline-flex min-h-12 shrink-0 items-center gap-1.5 rounded-full px-5 text-[14.5px] font-semibold transition-colors duration-[120ms]", urgent ? "bg-primary text-on-primary hover:bg-[#17413B] dark:hover:bg-[#DDFB7C]" : "border border-control hover:bg-selected")}>
          Starten<Icon name="arrow-right" size={16} />
        </Link>
      )}
    </li>
  );
}

/** Wiederkehrende Arbeit öffnen: mit Checkliste zum Abhaken, sonst die Übersicht. */
export const planHref = (p: Pick<ControlPlan, "id">) => `/wiederkehrend/detail?id=${p.id}`;

export const kindName = (k: ControlPlan["kind"]) => controlKindLabel[k];
