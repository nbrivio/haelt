"use client";
import Link from "next/link";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { can, type Location } from "@a-real/domain";
import { useApp, useData } from "@/lib/app";
import { isTerminal } from "@/components/order-row";
import { Mark } from "@/components/shell";
import { cx, Empty, Icon, LinkButton, Loading, type IconName } from "@/components/ui";
import { Roll } from "@/components/motion";
import { Action } from "@/components/action";
import { AliasSheet } from "@/components/aliases";
import { DEMO_WEATHER_POINT, sunPosition } from "@a-real/data";
import { Buehne } from "@/components/home/buehne";
import { ArealTabs } from "@/components/section-tabs";
import { arealElements, arealPlan } from "@/lib/areal";

const typeIcon: Record<Location["type"], IconName> = { site: "areal", building: "building", zone: "grounds", floor: "room", room: "room" };
const sourceLabel = (l: Location) => {
  if (l.geoSource === "gwr") return `amtlich (GWR)${l.geoRetrievedAt ? `, Stand ${new Date(l.geoRetrievedAt).toLocaleDateString("de-CH")}` : ""}`;
  if (l.geoSource === "manual") return "von Hand verortet";
  return null;
};

/**
 * Areal → Gebäude/Zone → Raum. Pro Gebäude eine Karte mit Räumen; Gebäude führen aufs Areal, Räume ins Inventar.
 * Seit 1.19 mit demselben dunklen Kopf wie «Aufgaben»: Titel, Zahlen, Zeichen rechts, die Bühne schliesst direkt an.
 */
function Areal() {
  const { me } = useApp();
  const data = useData(async (r) => ({ locations: await r.locations(), assets: await r.assets(), orders: await r.orders() }));
  const [editing, setEditing] = useState<string | null>(null);
  const ort = useSearchParams().get("ort");
  const router = useRouter();
  const [picked, setPicked] = useState<string | null | undefined>(undefined);
  const mainSite = useMemo(() => { const s = (data?.locations ?? []).filter((l) => l.type === "site" && !l.archivedAt); return s.find((x) => x.geoSource === "gwr") ?? s[0]; }, [data]);
  const elements = useMemo(() => (data && mainSite ? arealElements(mainSite.id, data.locations, data.orders, data.assets) : []), [data, mainSite]);
  const staged = useMemo(() => arealPlan(elements), [elements]);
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
  if (!data) return <div className="p-4 md:p-8"><Loading /></div>;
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

  const now = new Date();
  const late = (o: (typeof orders)[number]) => !!o.dueAt && new Date(o.dueAt) < now;
  const stat = (l: Location) => {
    const ids = new Set(subtree(l.id));
    const open = orders.filter((x) => ids.has(x.locationId) && !isTerminal(x));
    return { a: assets.filter((x) => ids.has(x.locationId)).length, o: open.length, late: open.filter(late).length };
  };
  const places = roots.flatMap((r) => kids(r.id));
  const allOpen = orders.filter((o) => !isTerminal(o));
  const detailOf = (l: Location) => [l.addresses[0], l.addresses.length > 1 ? `+ ${l.addresses.length - 1} ${l.addresses.length === 2 ? "weiterer Eingang" : "weitere Eingänge"}` : null,
    l.egid ? `EGID ${l.egid}` : l.type === "building" && l.geoSource === "manual" ? "ohne EGID" : null, sourceLabel(l)].filter(Boolean).join(" · ");
  const r_in = (bid: string) => !!ort && picked === undefined && subtree(bid).includes(ort) && bid === fromUrl;
  const rooms = (id: string): Location[] => kids(id).flatMap((k) => [k, ...rooms(k.id)]);

  return (
    <>
      <section className="bg-stage px-5 pt-3 text-stage-text md:px-10">
        <div className="mx-auto max-w-6xl">
          <p className="text-[13.5px] text-stage-dim">{roots.length === 1 ? <>{roots[0]!.name} · <span className="font-mono text-[12.5px]">{roots[0]!.code}</span></> : "\u00a0"}</p>
          <div className="mt-3 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
            <h1 className="font-display text-[42px] font-normal leading-none tracking-[-0.035em] md:text-[52px]">Areal</h1>
            <div className="flex flex-wrap items-center gap-2">
              {mayConfigure && !roots.length && <Action icon="plus" tone="lime" label="Areal einrichten" href="/areal/einrichten" />}
              {roots.length > 0 && can(me.role, "location.edit") && <Action icon="edit" tone="stage" label="Orte bearbeiten" href="/areal/verwalten" />}
            </div>
          </div>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 pb-6 md:pb-7">
            <ArealTabs current="orte" tone="stage" className="max-md:w-full" />
            {roots.length > 0 && (
              <p className="tnum text-[14.5px] text-stage-muted">
                {places.length} {places.length === 1 ? "Ort" : "Gebäude und Flächen"} · {allOpen.length > 0
                  ? <Link href="/offen" className="text-stage-text underline decoration-stage-line underline-offset-4 hover:decoration-stage-text"><Roll value={allOpen.length} /> {allOpen.length === 1 ? "Auftrag" : "Aufträge"} offen</Link>
                  : "nichts offen"}
                {allOpen.some(late) && <> · <span className="text-stage-text"><Roll value={allOpen.filter(late).length} /> überfällig</span></>}
              </p>
            )}
          </div>
        </div>
        {mainSite && staged && (
          <div className="mx-auto max-w-6xl pb-2">
            {/* Gleiche Bühne wie auf «Start» (ADR 0030): eine Bildsprache für das Areal */}
            <Buehne plan={staged.plan} schematic={staged.schematic} elements={elements} selectedId={selectedId} onSelect={(id) => select(id)} sky={null}
              sun={sunPosition(mainSite.point ?? DEMO_WEATHER_POINT, new Date())} className="h-[320px] md:h-[440px]" />
          </div>
        )}
      </section>
      <div className="mx-auto max-w-6xl px-4 pb-28 pt-6 md:px-8 md:pb-16 md:pt-8">
      {roots.length === 0 ? (
        <Empty title="Noch kein Areal" shape="01-footprint" action={mayConfigure && <LinkButton href="/areal/einrichten" variant="primary">Areal einrichten</LinkButton>}>
          {mayConfigure ? "Adresse eingeben, Gebäude wählen, benennen." : "Die Leitung richtet das Areal ein."}
        </Empty>
      ) : <>
      {roots.map((site) => (
        <section key={site.id} className="mb-10" aria-label={site.name}>
          {roots.length > 1 && <h2 className="mb-3 text-[20px] font-semibold tracking-[-0.015em]">{site.name} <span className="font-mono text-[13.5px] font-normal text-muted">{site.code}</span></h2>}
          <ul className="grid items-start gap-4 lg:grid-cols-2">
            {kids(site.id).map((b) => {
              const s0 = stat(b);
              const detail = detailOf(b);
              const inner = rooms(b.id);
              return (
                <li key={b.id} id={`ort-${b.id}`} className={cx("scroll-mt-24 overflow-hidden rounded-lg border bg-surface transition-[border-color,box-shadow] duration-[200ms] ease-[var(--ar-easing)]", b.id === selectedId || r_in(b.id) ? "border-primary shadow-[0_0_0_1px_var(--ar-ui-primary)]" : "border-line shadow-[0_0_0_0_var(--ar-ui-primary)]")}>
                  <div className="flex items-start gap-3 py-4 pl-4 pr-2">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-md bg-ground text-growth"><Icon name={typeIcon[b.type]} /></span>
                    <div className="min-w-0 flex-1">
                      <p className="font-mono text-[12.5px] text-muted">{b.code}</p>
                      <h3 className="text-[18px] font-semibold leading-tight tracking-[-0.01em]">{b.name}</h3>
                      {aka(b) && <p className="mt-0.5 truncate text-[13.5px] font-medium">{aka(b)}</p>}
                      {detail && <p className="mt-0.5 line-clamp-2 text-[12.5px] text-muted">{detail}</p>}
                    </div>
                    {s0.o > 0
                      ? <Link href={`/offen?ort=${b.id}&wer=alle`} aria-label={`${s0.o} offen in ${b.name}: zur Arbeit`} className={cx("group tnum inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full py-1 pl-3 pr-2 text-[12.5px] font-semibold transition-[background-color,transform] duration-[160ms] hover:bg-primary hover:text-on-primary active:scale-95", s0.late ? "bg-danger/10 text-danger" : "bg-surface-2 text-ink")}>{s0.o} offen{s0.late ? ` · ${s0.late} überfällig` : ""}<Icon name="chevron-right" size={16} className="transition-transform duration-[120ms] group-hover:translate-x-0.5" /></Link>
                      : <span className="tnum shrink-0 px-2.5 py-1 text-[12.5px] font-semibold text-muted">0 offen</span>}
                    {editBtn(b)}
                  </div>
                  <div className="flex flex-wrap gap-2 px-4 pb-4">
                    <button type="button" onClick={() => { select(b.id); window.scrollTo({ top: 0, behavior: "smooth" }); }} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-control px-4 text-[13.5px] font-semibold transition-[background-color,transform] duration-[160ms] hover:bg-selected active:scale-95"><Mark size={20} />Im Plan zeigen</button>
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
                            </Link>
                            {sr.o > 0 && <Link href={`/offen?ort=${b.id}&wer=alle`} aria-label={`${sr.o} offen in ${r.name}: zur Arbeit`} className={cx("tnum inline-flex min-h-11 shrink-0 items-center gap-0.5 rounded-full px-2.5 text-[12.5px] font-semibold transition-colors duration-[120ms] hover:bg-selected", sr.late ? "text-danger" : "text-ink")}>{sr.o} offen<Icon name="chevron-right" size={16} /></Link>}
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
      </div>
      {editLoc && <AliasSheet key={editLoc.id} location={editLoc} onClose={() => setEditing(null)} />}
    </>
  );
}


export default function ArealPage() {
  return <Suspense fallback={<Loading />}><Areal /></Suspense>;
}
