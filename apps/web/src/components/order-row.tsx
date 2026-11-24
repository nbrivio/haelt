"use client";
import type { Location, Member, WorkOrder } from "@haelt/domain";
import { fmtDate, isOverdue, locationPath } from "@/lib/format";
import { DuePill, PriorityPill, RowLink, StatusPill } from "./ui";

export const isTerminal = (o: WorkOrder) => o.status === "completed" || o.status === "cancelled";

export function OrderRow({ order, locations, members }: { order: WorkOrder; locations: Location[]; members: Member[] }) {
  const owner = members.find((m) => m.id === order.ownerId)?.displayName ?? "Unzugewiesen";
  const overdue = !isTerminal(order) && isOverdue(order.dueAt);
  const due = order.dueAt ? ` · fällig ${fmtDate(order.dueAt)}` : "";
  return (
    <RowLink href={`/aufgaben/detail?id=${order.id}`} title={order.title} meta={`${locationPath(order.locationId, locations)} · ${owner}${due}`}>
      {overdue && <DuePill label="Überfällig" />}
      <PriorityPill priority={order.priority} />
      <StatusPill status={order.status} />
    </RowLink>
  );
}
