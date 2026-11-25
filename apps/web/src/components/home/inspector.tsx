"use client";
import Link from "next/link";
import { usePersisted } from "@/lib/persist";
import type { Location, Member, WorkOrder } from "@a-real/domain";
import { locationTypeLabel } from "@a-real/domain";
import type { ArealElement } from "@/lib/areal";
import { fmtWhen, isOverdue } from "@/lib/format";
import { isTerminal } from "@/components/order-row";
import { cx, Icon, IconButton, LinkButton, StatusPill } from "@/components/ui";

/** Alles zu einem Gebäude oder einer Zone, ohne das Areal zu verlassen. */
export function Inspector({ el, locations, orders, members, onClose, className }: {
  el: ArealElement; locations: Location[]; orders: WorkOrder[]; members: Member[]; onClose(): void; className?: string;
}) {
  const [folded, setFolded] = usePersisted("inspector.zu", false);
  const kids = (id: string) => locations.filter((l) => l.parentId === id && !l.archivedAt);
  const subtree = (id: string): string[] => [id, ...kids(id).flatMap((k) => subtree(k.id))];
  const ids = new Set(subtree(el.id));
  const open = orders.filter((o) => ids.has(o.locationId) && !isTerminal(o))
    .sort((a, b) => Number(b.priority === "critical") - Number(a.priority === "critical") || (a.dueAt ?? "9").localeCompare(b.dueAt ?? "9"));
  const rooms = kids(el.id).sort((a, b) => a.code.localeCompare(b.code, "de-CH", { numeric: true }));
  const l = el.location;
  const source = l.egid ? `EGID ${l.egid} · amtlich (GWR)` : l.geoSource === "manual" ? "ohne EGID, von Hand verortet" : "Schematisch, keine echten Grundrisse";
  const stats: [string, number, boolean][] = [["offen", el.status.open, false], ["überfällig", el.status.overdue, el.status.overdue > 0], ["Objekte", el.assets, false], [el.type === "zone" ? "Bereiche" : "Räume", el.rooms, false]];

  return (
    <aside aria-label={`${el.name}, Details`} className={cx("flex flex-col self-start overflow-hidden rounded-lg border border-ground bg-surface shadow-[0_18px_48px_rgb(22_27_25/0.22)] motion-safe:animate-[ar-rise_200ms_cubic-bezier(0.2,0,0,1)]", className)}>
      <header className="flex items-start gap-3 bg-ground px-4 pb-4 pt-4 text-concrete">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-md bg-growth text-ground"><Icon name={el.type === "zone" ? "grounds" : "building"} /></span>
        <div className="min-w-0 flex-1">
          <p className="font-mono text-[13px] text-concrete/75">{el.code} · {locationTypeLabel[el.type]}</p>
          <h2 className="text-[22px] font-semibold leading-tight tracking-[-0.015em]">{el.name}</h2>
          {l.addresses[0] && <p className="mt-0.5 truncate text-[13px] text-concrete/75">{l.addresses[0]}{l.addresses.length > 1 ? ` + ${l.addresses.length - 1}` : ""}</p>}
        </div>
        <div className="-mr-2 -mt-2 flex">
          <button type="button" onClick={() => setFolded(!folded)} aria-expanded={!folded} aria-label={folded ? "Ausklappen" : "Einklappen"} title={folded ? "Ausklappen" : "Einklappen"}
            className="grid h-12 w-12 place-items-center rounded-md text-concrete hover:bg-white/10"><Icon name="chevron-right" size={20} className={cx("transition-transform duration-[200ms]", folded ? "-rotate-90" : "rotate-90")} /></button>
          <IconButton icon="close" label="Schliessen" onClick={onClose} className="text-concrete hover:bg-white/10 hover:text-concrete" />
        </div>
      </header>

      <div className={cx("min-h-0 flex-1 overflow-auto", folded && "hidden")}>
        <dl className="grid grid-cols-4 border-b border-line">
          {stats.map(([k, v, bad]) => (
            <div key={k} className="border-l border-line px-3 py-3 first:border-l-0">
              <dd className={cx("tnum text-[24px] font-bold leading-none tracking-[-0.03em]", bad && "text-danger")}>{v}</dd>
              <dt className="mt-1 text-[12px] text-muted">{k}</dt>
            </div>
          ))}
        </dl>

        <div className="flex gap-2 p-4">
          <LinkButton href={`/meldungen/neu?ort=${el.id}`} variant="primary" className="flex-1"><Icon name="plus" size={20} />Hier melden</LinkButton>
          <LinkButton href={`/inventar?ort=${el.id}`}><Icon name="inventory" size={20} />Inventar</LinkButton>
        </div>

        <section className="px-4 pb-4">
          <h3 className="mb-2 text-[13px] font-semibold">Offen hier</h3>
          {open.length === 0 ? <p className="flex items-center gap-2 text-[15px] text-muted"><Icon name="check" size={20} />Nichts offen.</p> : (
            <ul className="divide-y divide-line overflow-hidden rounded-md border border-line">
              {open.map((o) => (
                <li key={o.id}>
                  <Link href={`/auftraege/detail?id=${o.id}`} className="flex min-h-14 items-center gap-2 px-3 py-2 hover:bg-selected">
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5 font-semibold">{o.priority === "critical" && <Icon name="alert" size={16} className="text-danger" />}<span className="truncate">{o.title}</span></span>
                      <span className={cx("block truncate text-[13px]", isOverdue(o.dueAt) ? "font-medium text-danger" : "text-muted")}>
                        {locations.find((x) => x.id === o.locationId)?.name} · {members.find((m) => m.id === o.ownerId)?.displayName ?? "niemand"}{o.dueAt ? ` · ${isOverdue(o.dueAt) ? "überfällig seit" : "fällig"} ${fmtWhen(o.dueAt)}` : ""}
                      </span>
                    </span>
                    <StatusPill status={o.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        {rooms.length > 0 && (
          <section className="px-4 pb-4">
            <h3 className="mb-2 text-[13px] font-semibold">{el.type === "zone" ? "Bereiche" : "Räume"}</h3>
            <ul className="flex flex-wrap gap-1.5">
              {rooms.map((r) => (
                <li key={r.id}><Link href={`/inventar?ort=${r.id}`} className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-line px-3 text-[14px] hover:bg-selected"><span className="font-mono text-[12px] text-muted">{r.code}</span>{r.name}</Link></li>
              ))}
            </ul>
          </section>
        )}
        <p className="border-t border-line px-4 py-3 text-[12px] text-muted">{source}</p>
      </div>
    </aside>
  );
}
