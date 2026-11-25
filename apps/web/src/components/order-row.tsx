"use client";
import type { Location, Member, WorkOrder } from "@a-real/domain";
import { fmtWhen, isOverdue, locationCode, locationPath } from "@/lib/format";
import { useApp } from "@/lib/app";
import { DuePill, PriorityPill, RowLink, StatusPill } from "./ui";

export const isTerminal = (o: WorkOrder) => o.status === "completed" || o.status === "cancelled";

/** Auftrag in einer Liste: Titel, Ort mit Referenz, Zuständigkeit, Fälligkeit, Status. */
export function OrderRow({ order, locations, members }: { order: WorkOrder; locations: Location[]; members: Member[] }) {
  const { me } = useApp();
  const owner = order.ownerId === me.id ? "du" : members.find((m) => m.id === order.ownerId)?.displayName ?? "Niemand zugewiesen";
  const overdue = !isTerminal(order) && isOverdue(order.dueAt);
  return (
    <RowLink href={`/auftraege/detail?id=${order.id}`} title={order.title}
      meta={<><span className="font-mono text-[13px]">{locationCode(order.locationId, locations)}</span> · {locationPath(order.locationId, locations)} · {owner}{order.dueAt && !overdue ? ` · fällig ${fmtWhen(order.dueAt)}` : ""}</>}>
      {overdue && <DuePill label={`Überfällig seit ${fmtWhen(order.dueAt!)}`} />}
      <PriorityPill priority={order.priority} />
      <StatusPill status={order.status} />
    </RowLink>
  );
}
