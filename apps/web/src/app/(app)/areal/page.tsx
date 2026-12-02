"use client";
import Link from "next/link";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { can, type Location } from "@a-real/domain";
import { useApp, useData } from "@/lib/app";
import { isTerminal } from "@/components/order-row";
import { Mark } from "@/components/shell";
import { cx, Empty, Icon, LinkButton, Loading, PageHeader, type IconName } from "@/components/ui";
import { AliasSheet } from "@/components/aliases";
import { demoSchematic, demoSchematicBounds } from "@a-real/data";
import { Punktplan } from "@/components/punktplan";
import { arealElements } from "@/lib/areal";

const typeIcon: Record<Location["type"], IconName> = { site: "areal", building: "building", zone: "grounds", floor: "room", room: "room" };
const sourceLabel = (l: Location) => {
  if (l.geoSource === "gwr") return `amtlich (GWR)${l.geoRetrievedAt ? `, Stand ${new Date(l.geoRetrievedAt).toLocaleDateString("de-CH")}` : ""}`;
  if (l.geoSource === "manual") return "von Hand verortet";
  return null;
};

/** Areal → Gebäude/Zone → Raum. Pro Gebäude eine Karte mit Räumen; Gebäude führen aufs Areal, Räume ins Inventar. */
function Areal() {
  const { me } = useApp();
  const data = useData(async (r) => ({ locations: await r.locations(), assets: await r.assets(), orders: await r.orders() }));
  const [editing, setEditing] = useState<string | null>(null);
  const ort = useSearchParams().get("ort");
  const router = useRouter();
  const [picked, setPicked] = useState<string | null | undefined>(undefined);
  const mainSite = useMemo(() => { const s = (data?.locations ?? []).filter((l) => l.type === "site" && !l.archivedAt); return s.find((x) => x.geoSource === "gwr") ?? s[0]; }, [data]);
  const elements = useMemo(() => (data && mainSite ? arealElements(mainSite.id, data.locations, data.orders, data.assets) : []), [data, mainSite]);
  // ?ort= aus Suche oder Liste: Raum → zugehöriges Gebäude
  const fromUrl = useMemo(() => {
    if (!ort || !data) return null;
    for (let l = data.locations.find((x) => x.id === ort); l; l = data.locations.find((x) => x.id === l!.parentId)) if (elements.some((e) => e.id === l.id)) return l.id;
    return null;
  }, [ort, data, elements]);
  const selectedId = picked === undefined ? fromUrl : picked;
  useEffect(() => {
    if (selectedId && picked !== undefined) document.getElementById(`ort-${selectedId}`)?.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [selectedId, picked]);
  const select = (id: string | null) => { setPicked(id); if (ort) router.replace("/areal", { scroll: false }); };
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
  const r_in = (bid: string) => !!ort && picked === undefined && subtree(bid).includes(ort) && bid === fromUrl;
  const rooms = (id: string): Location[] => kids(id).flatMap((k) => [k, ...rooms(k.id)]);

  return (
    <>
      <PageHeader title="Areal" eyebrow={roots.length === 1 ? <span>{roots[0]!.name} · <span className="font-mono text-[12.5px]">{roots[0]!.code}</span></span> : undefined}>
        {mayConfigure && <LinkButton href="/areal/einrichten" variant={roots.length ? "secondary" : "primary"}><Icon name="plus" size={20} />Areal einrichten</LinkButton>}
      </PageHeader>
      <nav aria-label="Betrieb" className="-mt-2 mb-6 flex flex-wrap gap-2">
        <LinkButton href="/inventar" variant="secondary" className="min-h-11 text-[13.5px]"><Icon name="inventory" size={20} />Inventar</LinkButton>
        <LinkButton href="/lager" variant="secondary" className="min-h-11 text-[13.5px]"><Icon name="equipment" size={20} />Lager</LinkButton>
        <LinkButton href="/firmen" variant="secondary" className="min-h-11 text-[13.5px]"><Icon name="user" size={20} />Firmen</LinkButton>
        {mayConfigure && <LinkButton href="/areal/qr" variant="secondary" className="min-h-11 text-[13.5px]"><Icon name="qr" size={20} />QR für Meldungen</LinkButton>}
        {can(me.role, "location.edit") && <LinkButton href="/areal/verwalten" variant="secondary" className="min-h-11 text-[13.5px]"><Icon name="edit" size={20} />Verwalten</LinkButton>}
      </nav>
      {roots.length === 0 ? (
        <Empty title="Noch kein Areal" shape="01-footprint" action={mayConfigure && <LinkButton href="/areal/einrichten" variant="primary">Areal einrichten</LinkButton>}>
          {mayConfigure ? "Adresse eingeben, Gebäude wählen, benennen." : "Die Leitung richtet das Areal ein."}
        </Empty>
      ) : <>
      {mainSite && (() => {
        const real = !!mainSite.point && elements.some((e) => e.location.point);
        return (
          <div className="mb-8 rounded-lg bg-stage px-2 py-3 md:px-10">
            <Punktplan labels className="mx-auto max-w-[760px]" elements={elements} shapes={real ? undefined : demoSchematic} bounds={real ? undefined : demoSchematicBounds} selectedId={selectedId} onSelect={(id) => select(id === selectedId ? null : id)} />
          </div>
        );
      })()}
      {roots.map((site) => (
        <section key={site.id} className="mb-10" aria-label={site.name}>
          {roots.length > 1 && <h2 className="mb-3 text-[20px] font-semibold tracking-[-0.015em]">{site.name} <span className="font-mono text-[13.5px] font-normal text-muted">{site.code}</span></h2>}
          <ul className="grid items-start gap-4 lg:grid-cols-2">
            {kids(site.id).map((b) => {
              const s0 = stat(b);
              const detail = detailOf(b);
              const inner = rooms(b.id);
              return (
                <li key={b.id} id={`ort-${b.id}`} className={cx("scroll-mt-24 overflow-hidden rounded-lg border bg-surface", b.id === selectedId || r_in(b.id) ? "border-2 border-primary" : "border-line")}>
                  <div className="flex items-start gap-3 py-4 pl-4 pr-2">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-md bg-ground text-growth"><Icon name={typeIcon[b.type]} /></span>
                    <div className="min-w-0 flex-1">
                      <p className="font-mono text-[12.5px] text-muted">{b.code}</p>
                      <h3 className="text-[18px] font-semibold leading-tight tracking-[-0.01em]">{b.name}</h3>
                      {aka(b) && <p className="mt-0.5 truncate text-[13.5px] font-medium">{aka(b)}</p>}
                      {detail && <p className="mt-0.5 line-clamp-2 text-[12.5px] text-muted">{detail}</p>}
                    </div>
                    <span className={cx("tnum shrink-0 rounded-full px-2.5 py-1 text-[12.5px] font-semibold", s0.o ? "bg-surface-2 text-ink" : "text-muted")}>{s0.o} offen</span>
                    {editBtn(b)}
                  </div>
                  <div className="flex flex-wrap gap-2 px-4 pb-4">
                    <button type="button" onClick={() => { select(b.id); window.scrollTo({ top: 0, behavior: "smooth" }); }} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-control px-4 text-[13.5px] font-semibold hover:bg-selected"><Mark size={20} />Im Plan zeigen</button>
                    <LinkButton href={`/inventar?ort=${b.id}`} variant="quiet" className="min-h-11 text-[13.5px]"><Icon name="inventory" size={20} />{s0.a} {s0.a === 1 ? "Objekt" : "Objekte"}</LinkButton>
                  </div>
                  {inner.length > 0 && (
                    <ul className="border-t border-line">
                      {inner.map((r) => {
                        const sr = stat(r);
                        return (
                          <li key={r.id} className={cx("flex items-center border-b border-line pr-1 last:border-b-0", r.id === ort && picked === undefined && "bg-selected")}>
                            <Link href={`/inventar?ort=${r.id}`} className="flex min-h-12 min-w-0 flex-1 items-center gap-3 py-2 pl-4 pr-2 transition-colors duration-[120ms] hover:bg-selected">
                              <span className="w-16 shrink-0 font-mono text-[12px] text-muted">{r.code}</span>
                              <span className="min-w-0 flex-1">
                                <span className="block truncate font-medium">{r.name}</span>
                                {aka(r) && <span className="block truncate text-[12.5px] text-muted">{aka(r)}</span>}
                              </span>
                              {sr.o > 0 && <span className="tnum shrink-0 text-[12.5px] font-semibold text-warning">{sr.o} offen</span>}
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
      </>}
      {editLoc && <AliasSheet key={editLoc.id} location={editLoc} onClose={() => setEditing(null)} />}
    </>
  );
}


export default function ArealPage() {
  return <Suspense fallback={<Loading />}><Areal /></Suspense>;
}
