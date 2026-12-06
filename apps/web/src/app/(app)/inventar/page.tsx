"use client";
import { Suspense, useState, type ReactNode } from "react";
import { ArealInhalt, ArealKopf } from "@/components/areal-kopf";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { can, replacement, replacementLabel, type Asset } from "@a-real/domain";
import { useApp, useData } from "@/lib/app";
import { locationCode, locationPath } from "@/lib/format";
import { BackLink, ConditionPill, Count, cx, Empty, Icon, inputCls, LinkButton, listCls, Loading, Segmented } from "@/components/ui";
import { Action } from "@/components/action";
import { useFlip } from "@/components/motion";

type View = "alle" | "ersatz" | "offen" | "gut";
/** Was Aufmerksamkeit braucht, zuerst: unsicher, mangelhaft, nie beurteilt, befriedigend, gut. */
const attention: Record<Asset["condition"], number> = { unsafe: 0, poor: 1, unknown: 2, fair: 3, good: 4 };
/** «Ersatz»: nötig (Zustand oder Nutzungsdauer erreicht) und bald. Ersetzt die frühere Ansicht «Handlungsbedarf». */
const inView = (a: Asset, v: View) =>
  v === "alle" || (v === "ersatz" ? !!replacement(a) : v === "offen" ? a.condition === "unknown" : a.condition === "good" || a.condition === "fair");

const due = (a: Asset) => (replacement(a)?.state === "due" ? 0 : 1);

function Inventory() {
  const { me } = useApp();
  const params = useSearchParams();
  const ort = params.get("ort");
  const raw = params.get("zustand");
  const view: View = raw === "ersatz" || raw === "handlung" ? "ersatz" : raw === "offen" || raw === "gut" ? raw : "alle";
  const [q, setQ] = useState("");
  const flip = useFlip<HTMLUListElement>();
  const data = useData(async (r) => ({ assets: await r.assets(), locations: await r.locations() }));
  if (!data) return <div className="p-4 md:p-8"><Loading /></div>;
  const kids = (id: string): string[] => [id, ...data.locations.filter((l) => l.parentId === id).flatMap((l) => kids(l.id))];
  const scope = ort ? new Set(kids(ort)) : null;
  const place = ort ? data.locations.find((l) => l.id === ort) : undefined;
  const active = data.assets.filter((a) => a.lifecycle === "active" && (!scope || scope.has(a.locationId)));
  const needle = q.trim().toLowerCase();
  const rows = active
    .filter((a) => inView(a, view))
    .filter((a) => !needle || [a.name, a.assetTag, a.category, a.serialNumber ?? "", locationPath(a.locationId, data.locations), locationCode(a.locationId, data.locations)].some((s) => s.toLowerCase().includes(needle)))
    .sort((a, b) => (view === "ersatz" ? due(a) - due(b) : 0) || attention[a.condition] - attention[b.condition] || a.assetTag.localeCompare(b.assetTag));
  const n = (v: View) => active.filter((a) => inView(a, v)).length;
  const mayCreate = can(me.role, "asset.create");
  const href = (v: View) => `/inventar?${new URLSearchParams({ ...(ort ? { ort } : {}), ...(v !== "alle" ? { zustand: v } : {}) })}`;
  const views: (readonly [View, ReactNode])[] = [
    ["alle", <>Alle<Count n={n("alle")} /></>],
    ["ersatz", <>Ersatz<Count n={n("ersatz")} /></>],
    ["offen", <>Nie beurteilt<Count n={n("offen")} /></>],
    ["gut", "In Ordnung"],
  ];

  return (
    <>
      <ArealKopf current="inventar" title={place ? place.name : "Inventar"} eyebrow={place ? <>Inventar · <span className="font-mono text-[12.5px]">{place.code}</span></> : "Geräte, Mobiliar, Maschinen"}
        actions={mayCreate && <Action icon="plus" tone="lime" label="Objekt erfassen" href={`/inventar/neu${ort ? `?ort=${ort}` : ""}`} />} />
      <ArealInhalt>
      {place && <BackLink href={`/areal?ort=${place.id}`}>{place.name} auf dem Areal</BackLink>}

      {data.assets.length > 0 && (
        <div className="mb-6 flex flex-col gap-3">
          <label className="relative block">
            <span className="sr-only">Inventar durchsuchen</span>
            <Icon name="search" size={20} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input className={`${inputCls} pl-10`} type="search" placeholder="Name, INV-Nummer, Raum oder Seriennummer" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
          <div className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] md:mx-0 md:px-0">
            <Segmented label="Zustand" value={view} options={views} hrefFor={href} />
          </div>
        </div>
      )}

      {rows.length ? (
        <ul ref={flip} aria-label="Objekte" className={cx(listCls, "relative")}>
          {rows.map((a) => (
            <li key={a.id} data-flip={a.id} className="ar-page">
              <Link href={`/inventar/objekt?id=${a.id}`} className="group flex min-h-16 items-center gap-4 px-3 py-4 transition-colors duration-[120ms] hover:bg-selected">
                <span className="min-w-0 flex-1">
                  <span className="block text-[16px] font-semibold leading-snug">{a.name}</span>
                  <span className="mt-1 block text-[13.5px] text-muted"><span className="font-mono">{locationCode(a.locationId, data.locations)}</span> · {locationPath(a.locationId, data.locations)}</span>
                  <span className="mt-1 block text-[13.5px] text-muted"><span className="font-mono">{a.assetTag}</span> · {a.category}{a.acquiredYear ? <span className="tnum"> · {a.acquiredYear}</span> : null}</span>
                  <span className="mt-1 flex flex-wrap items-center gap-x-3 sm:hidden"><ConditionPill condition={a.condition} /><Ersatz asset={a} /></span>
                </span>
                <span className="hidden items-center gap-4 sm:flex"><Ersatz asset={a} /><ConditionPill condition={a.condition} /></span>
                <Icon name="chevron-right" size={20} className="text-muted transition-transform duration-[120ms] group-hover:translate-x-0.5" />
              </Link>
            </li>
          ))}
        </ul>
      ) : needle ? (
        <Empty title={`Nichts gefunden für «${q.trim()}»`} shape="07-zone">INV-Nummer oder Raumnummer versuchen.</Empty>
      ) : active.length ? (
        <Empty title={{ alle: "", ersatz: "Kein Ersatz nötig", offen: "Alles beurteilt", gut: "Nichts in Ordnung" }[view]} shape="07-zone">
          {view === "ersatz" ? "Nichts mangelhaft, unsicher oder am Ende der Nutzungsdauer." : view === "offen" ? "Jedes Objekt hat einen Zustand." : "Noch nichts beurteilt."}
        </Empty>
      ) : (
        <Empty title={place ? `In ${place.name} ist noch nichts erfasst` : "Noch keine Objekte"} shape="07-zone"
          action={mayCreate && <LinkButton href={`/inventar/neu${ort ? `?ort=${ort}` : ""}`} variant="primary">Erstes Objekt erfassen</LinkButton>}>
          Name, Ort, Etikett mit QR-Code.
        </Empty>
      )}
      </ArealInhalt>
    </>
  );
}

/** «Ersatz nötig» oder «Ersatz 2027»: Wort ohne Farbe; die Dringlichkeit steht im Wort. */
function Ersatz({ asset }: { asset: Asset }) {
  const r = replacement(asset);
  if (!r) return null;
  return <span className={cx("whitespace-nowrap text-[13.5px]", r.state === "due" ? "font-semibold text-ink" : "text-muted")}>{replacementLabel(r)}</span>;
}

export default function InventoryPage() {
  return <Suspense fallback={<Loading />}><Inventory /></Suspense>;
}
