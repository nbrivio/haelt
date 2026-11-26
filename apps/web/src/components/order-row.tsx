"use client";
import type { Location, Member, WorkOrder } from "@a-real/domain";
import { fmtWhen, isOverdue, locationCode, locationPath } from "@/lib/format";
import { useApp } from "@/lib/app";
import { DuePill, PriorityPill, RowLink, StatusPill } from "./ui";

export const isTerminal = (o: WorkOrder) => o.status === "completed" || o.status === "cancelled";

/** Auftrag in einer Liste: Titel, Ort mit Referenz, Zuständigkeit, Fälligkeit, Status. */
export function OrderRow({ order, locations, members, href, current, compact }: { order: WorkOrder; locations: Location[]; members: Member[]; href?: string; current?: boolean; compact?: boolean }) {
  const { me } = useApp();
  const owner = order.ownerId === me.id ? "du" : members.find((m) => m.id === order.ownerId)?.displayName ?? "Niemand zugewiesen";
  const overdue = !isTerminal(order) && isOverdue(order.dueAt);
  return (
    <RowLink href={href ?? `/auftraege/detail?id=${order.id}`} current={current} compact={compact} title={order.title}
      lead={<span className="w-[62px] shrink-0 font-mono text-[12px] text-muted">{locationCode(order.locationId, locations)}</span>}
      meta={<>{locationPath(order.locationId, locations)} · {owner}{order.dueAt && !overdue ? ` · fällig ${fmtWhen(order.dueAt)}` : ""}</>}>
      {overdue && <DuePill label={`Überfällig seit ${fmtWhen(order.dueAt!)}`} />}
      <PriorityPill priority={order.priority} />
      <StatusPill status={order.status} />
    </RowLink>
  );
}
