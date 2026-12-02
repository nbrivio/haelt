"use client";
import Link from "next/link";
import { repeatLabel, statusLabel, type Location, type Member, type WorkOrder } from "@a-real/domain";
import { fmtWhen, isOverdue, locationCode, locationPath } from "@/lib/format";
import { useApp } from "@/lib/app";
import { cx, Icon, LateDot } from "./ui";

export const isTerminal = (o: WorkOrder) => o.status === "completed" || o.status === "cancelled";

/** Auftrag in einer Liste, im Format von «Heute»: Titel, Ort mit Nummer, Fälligkeit und Zustand in einer Zeile. */
export function OrderRow({ order, locations, members, href, current, compact }: { order: WorkOrder; locations: Location[]; members: Member[]; href?: string; current?: boolean; compact?: boolean }) {
  const { me } = useApp();
  const owner = order.ownerId === me.id ? "du" : members.find((m) => m.id === order.ownerId)?.displayName ?? "nicht zugewiesen";
  const overdue = !isTerminal(order) && isOverdue(order.dueAt);
  const critical = order.priority === "critical" && !isTerminal(order);
  const when = overdue ? `fällig seit ${fmtWhen(order.dueAt!)}` : order.dueAt && !isTerminal(order) ? `fällig ${fmtWhen(order.dueAt)}` : null;
  return (
    <li className={cx(current && "bg-selected")}>
      <Link href={href ?? `/auftraege/detail?id=${order.id}`} aria-current={current || undefined} scroll={!compact} className="group flex min-h-16 items-center gap-4 px-3 py-4 transition-colors duration-[120ms] hover:bg-selected">
        <span className="min-w-0 flex-1">
          <span className="block text-[16px] font-semibold leading-snug">{order.title}</span>
          <span className="mt-1 block text-[13.5px] text-muted"><span className="font-mono">{locationCode(order.locationId, locations)}</span> · {locationPath(order.locationId, locations)}</span>
          <span className={cx("mt-1 flex flex-wrap items-center gap-x-2 text-[13.5px]", critical ? "font-semibold text-danger" : "text-muted")}>
            {critical ? <Icon name="alert" size={16} /> : overdue ? <LateDot /> : null}
            {[critical ? "Gefahr" : order.priority === "high" && !isTerminal(order) ? "Hoch" : null, when, statusLabel[order.status], owner, order.repeat && !isTerminal(order) ? repeatLabel(order.repeat) : null].filter(Boolean).join(" · ")}
          </span>
        </span>
        <Icon name="chevron-right" size={20} className="shrink-0 text-muted transition-transform duration-[120ms] group-hover:translate-x-0.5" />
      </Link>
    </li>
  );
}
