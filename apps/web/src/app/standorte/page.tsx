"use client";
import { locationTypeLabel, type Location } from "@haelt/domain";
import { useData } from "@/lib/app";
import { isTerminal } from "@/components/order-row";
import { PageHeader } from "@/components/ui";

export default function SitesPage() {
  const data = useData(async (r) => ({ locations: await r.locations(), assets: await r.assets(), orders: await r.orders() }));
  if (!data) return <p className="text-muted" aria-busy="true">Lädt …</p>;
  const { locations, assets, orders } = data;
  const kids = (id: string | null) => locations.filter((l) => l.parentId === id).sort((a, b) => a.code.localeCompare(b.code));
  const subtree = (id: string): string[] => [id, ...kids(id).flatMap((k) => subtree(k.id))];
  const Node = ({ l, depth }: { l: Location; depth: number }) => {
    const ids = new Set(subtree(l.id));
    const a = assets.filter((x) => ids.has(x.locationId)).length;
    const o = orders.filter((x) => ids.has(x.locationId) && !isTerminal(x)).length;
    return (
      <li>
        <div className="flex min-h-12 items-center gap-3 border-b border-line px-4 py-2" style={{ paddingLeft: 16 + depth * 20 }}>
          <span className="min-w-0 flex-1">
            <span className={depth < 2 ? "font-bold" : "font-medium"}>{l.name}</span>
            <span className="ml-2 font-mono text-[12px] text-muted">{l.code}</span>
            <span className="ml-2 text-[12px] text-muted">{locationTypeLabel[l.type]}</span>
          </span>
          <span className="text-[13px] text-muted">{a} Objekte</span>
          <span className={`text-[13px] font-semibold ${o ? "text-warning" : "text-muted"}`}>{o} offen</span>
        </div>
        {kids(l.id).length > 0 && <ul>{kids(l.id).map((k) => <Node key={k.id} l={k} depth={depth + 1} />)}</ul>}
      </li>
    );
  };
  return (
    <>
      <PageHeader title="Standorte" eyebrow="Liste. Ein Plan folgt, sobald geprüfte Pläne vorliegen." />
      <ul className="overflow-hidden rounded-xl border border-line bg-surface">{kids(null).map((l) => <Node key={l.id} l={l} depth={0} />)}</ul>
    </>
  );
}
