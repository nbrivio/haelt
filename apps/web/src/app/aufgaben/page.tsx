"use client";
import Link from "next/link";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { can } from "@haelt/domain";
import { useApp, useData } from "@/lib/app";
import { Empty, List, PageHeader } from "@/components/ui";
import { isTerminal, OrderRow } from "@/components/order-row";

const FILTERS = [["meine", "Meine"], ["team", "Team"], ["erledigt", "Abgeschlossen"]] as const;

function Orders() {
  const { me, members } = useApp();
  const f = useSearchParams().get("f") ?? "meine";
  const data = useData(async (r) => ({ orders: await r.orders(), locations: await r.locations() }));
  if (!data) return <p className="text-muted" aria-busy="true">Lädt …</p>;
  const seeAll = can(me.role, "order.viewAll");
  const visible = data.orders.filter((o) => seeAll || o.ownerId === me.id);
  const rows = visible
    .filter((o) => (f === "erledigt" ? isTerminal(o) : !isTerminal(o) && (f === "team" || o.ownerId === me.id)))
    .sort((a, b) => (a.dueAt ?? "9").localeCompare(b.dueAt ?? "9"));
  return (
    <>
      <PageHeader title="Aufgaben" />
      <div role="tablist" aria-label="Filter" className="mb-4 inline-flex gap-1 rounded-xl bg-surface-2 p-1">
        {FILTERS.map(([key, label]) => (
          <Link key={key} href={`/aufgaben?f=${key}`} role="tab" aria-selected={f === key} className={`flex min-h-11 items-center rounded-lg px-4 text-[14px] font-semibold ${f === key ? "bg-surface" : "text-muted"}`}>{label}</Link>
        ))}
      </div>
      {rows.length ? <List>{rows.map((o) => <OrderRow key={o.id} order={o} locations={data.locations} members={members} />)}</List>
        : <Empty title="Keine Aufträge in dieser Ansicht">{!seeAll && "Du siehst die Aufträge, die dir zugewiesen sind."}</Empty>}
    </>
  );
}
export default function OrdersPage() {
  return <Suspense fallback={<p className="text-muted">Lädt …</p>}><Orders /></Suspense>;
}
