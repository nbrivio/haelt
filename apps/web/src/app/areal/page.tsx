"use client";
import Link from "next/link";
import { useState } from "react";
import { can, type Location } from "@a-real/domain";
import { useApp, useData } from "@/lib/app";
import { isTerminal } from "@/components/order-row";
import { Mark } from "@/components/shell";
import { cx, Empty, Icon, LinkButton, Loading, PageHeader, type IconName } from "@/components/ui";
import { AliasSheet } from "@/components/aliases";

const typeIcon: Record<Location["type"], IconName> = { site: "areal", building: "building", zone: "grounds", floor: "room", room: "room" };
const sourceLabel = (l: Location) => {
  if (l.geoSource === "gwr") return `amtlich (GWR)${l.geoRetrievedAt ? `, Stand ${new Date(l.geoRetrievedAt).toLocaleDateString("de-CH")}` : ""}`;
  if (l.geoSource === "manual") return "von Hand verortet";
  return null;
};

/** Areal → Gebäude/Zone → Raum. Pro Gebäude eine Karte mit Räumen; Gebäude führen aufs Areal, Räume ins Inventar. */
export default function ArealPage() {
  const { me } = useApp();
  const data = useData(async (r) => ({ locations: await r.locations(), assets: await r.assets(), orders: await r.orders() }));
  const [editing, setEditing] = useState<string | null>(null);
  if (!data) return <Loading />;
  const { locations, assets, orders } = data;
  const mayConfigure = can(me.role, "site.configure");
  const mayName = can(me.role, "location.name");
  const editLoc = editing ? locations.find((l) => l.id === editing) : undefined;
  const aka = (l: Location) => (l.aliases?.length ? `auch «${l.aliases.join("», «")}»` : null);
  const editBtn = (l: Location) => mayName && (
    <button type="button" onClick={() => setEditing(l.id)} aria-label={`Rufnamen für ${l.name} bearbeiten`} title="Rufnamen bearbeiten"
      className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-muted hover:bg-selected hover:text-ink"><Icon name="edit" size={20} /></button>
  );
  const kids = (id: string | null) => locations.filter((l) => l.parentId === id && !l.archivedAt).sort((a, b) => a.code.localeCompare(b.code, "de-CH", { numeric: true }));
  const subtree = (id: string): string[] => [id, ...kids(id).flatMap((k) => subtree(k.id))];
  const roots = kids(null);

  const stat = (l: Location) => {
    const ids = new Set(subtree(l.id));
    return { a: assets.filter((x) => ids.has(x.locationId)).length, o: orders.filter((x) => ids.has(x.locationId) && !isTerminal(x)).length };
  };
  const detailOf = (l: Location) => [l.addresses[0], l.addresses.length > 1 ? `+ ${l.addresses.length - 1} ${l.addresses.length === 2 ? "weiterer Eingang" : "weitere Eingänge"}` : null,
    l.egid ? `EGID ${l.egid}` : l.type === "building" && l.geoSource === "manual" ? "ohne EGID" : null, sourceLabel(l)].filter(Boolean).join(" · ");
  const rooms = (id: string): Location[] => kids(id).flatMap((k) => [k, ...rooms(k.id)]);

  return (
    <>
      <PageHeader title="Gebäude und Räume" eyebrow={roots.length === 1 ? <span>{roots[0]!.name} · <span className="font-mono text-[13px]">{roots[0]!.code}</span></span> : undefined}>
        {mayConfigure && <LinkButton href="/areal/einrichten" variant={roots.length ? "secondary" : "primary"}><Icon name="plus" size={20} />Areal einrichten</LinkButton>}
      </PageHeader>
      {roots.length === 0 ? (
        <Empty title="Noch kein Areal" shape="01-footprint" action={mayConfigure && <LinkButton href="/areal/einrichten" variant="primary">Areal einrichten</LinkButton>}>
          {mayConfigure ? "Adresse eingeben, Gebäude auf der Karte wählen, eure Namen vergeben." : "Die Leitung Hauswartung richtet das Areal ein."}
        </Empty>
      ) : roots.map((site) => (
        <section key={site.id} className="mb-10" aria-label={site.name}>
          {roots.length > 1 && <h2 className="mb-3 text-[22px] font-semibold tracking-[-0.015em]">{site.name} <span className="font-mono text-[14px] font-normal text-muted">{site.code}</span></h2>}
          <ul className="grid items-start gap-4 lg:grid-cols-2">
            {kids(site.id).map((b) => {
              const s0 = stat(b);
              const detail = detailOf(b);
              const inner = rooms(b.id);
              return (
                <li key={b.id} className="overflow-hidden rounded-lg border border-line bg-surface">
                  <div className="flex items-start gap-3 py-4 pl-4 pr-2">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-md bg-ground text-growth"><Icon name={typeIcon[b.type]} /></span>
                    <div className="min-w-0 flex-1">
                      <p className="font-mono text-[13px] text-muted">{b.code}</p>
                      <h3 className="text-[19px] font-semibold leading-tight tracking-[-0.01em]">{b.name}</h3>
                      {aka(b) && <p className="mt-0.5 truncate text-[14px] font-medium">{aka(b)}</p>}
                      {detail && <p className="mt-0.5 line-clamp-2 text-[13px] text-muted">{detail}</p>}
                    </div>
                    <span className={cx("tnum shrink-0 rounded-full px-2.5 py-1 text-[13px] font-semibold", s0.o ? "bg-signal text-[#161B19]" : "bg-surface-2 text-muted")}>{s0.o} offen</span>
                    {editBtn(b)}
                  </div>
                  <div className="flex flex-wrap gap-2 px-4 pb-4">
                    <LinkButton href={`/?ort=${b.id}`} className="min-h-11 text-[14px]"><Mark size={20} />Auf dem Areal</LinkButton>
                    <LinkButton href={`/inventar?ort=${b.id}`} variant="quiet" className="min-h-11 text-[14px]"><Icon name="inventory" size={20} />{s0.a} {s0.a === 1 ? "Objekt" : "Objekte"}</LinkButton>
                  </div>
                  {inner.length > 0 && (
                    <ul className="border-t border-line">
                      {inner.map((r) => {
                        const sr = stat(r);
                        return (
                          <li key={r.id} className="flex items-center border-b border-line pr-1 last:border-b-0">
                            <Link href={`/inventar?ort=${r.id}`} className="flex min-h-12 min-w-0 flex-1 items-center gap-3 py-2 pl-4 pr-2 transition-colors duration-[120ms] hover:bg-selected">
                              <span className="w-16 shrink-0 font-mono text-[12px] text-muted">{r.code}</span>
                              <span className="min-w-0 flex-1">
                                <span className="block truncate font-medium">{r.name}</span>
                                {aka(r) && <span className="block truncate text-[13px] text-muted">{aka(r)}</span>}
                              </span>
                              {sr.o > 0 && <span className="tnum shrink-0 text-[13px] font-semibold text-warning">{sr.o} offen</span>}
                            </Link>
                            {editBtn(r)}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {editLoc && <AliasSheet key={editLoc.id} location={editLoc} onClose={() => setEditing(null)} />}
    </>
  );
}

