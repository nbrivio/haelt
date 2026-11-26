"use client";
import { Suspense, useState, type ReactNode } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { can, type Asset } from "@a-real/domain";
import { useApp, useData } from "@/lib/app";
import { locationCode, locationPath } from "@/lib/format";
import { BackLink, ConditionPill, Count, Empty, Icon, inputCls, LinkButton, Loading, PageHeader, Segmented } from "@/components/ui";

type View = "alle" | "handlung" | "offen" | "gut";
/** Was Aufmerksamkeit braucht, zuerst: unsicher, mangelhaft, nie beurteilt, befriedigend, gut. */
const attention: Record<Asset["condition"], number> = { unsafe: 0, poor: 1, unknown: 2, fair: 3, good: 4 };
const inView = (a: Asset, v: View) =>
  v === "alle" || (v === "handlung" ? a.condition === "unsafe" || a.condition === "poor" : v === "offen" ? a.condition === "unknown" : a.condition === "good" || a.condition === "fair");

function Inventory() {
  const { me } = useApp();
  const params = useSearchParams();
  const ort = params.get("ort");
  const raw = params.get("zustand");
  const view: View = raw === "handlung" || raw === "offen" || raw === "gut" ? raw : "alle";
  const [q, setQ] = useState("");
  const data = useData(async (r) => ({ assets: await r.assets(), locations: await r.locations() }));
  if (!data) return <Loading />;
  const kids = (id: string): string[] => [id, ...data.locations.filter((l) => l.parentId === id).flatMap((l) => kids(l.id))];
  const scope = ort ? new Set(kids(ort)) : null;
  const place = ort ? data.locations.find((l) => l.id === ort) : undefined;
  const active = data.assets.filter((a) => a.lifecycle === "active" && (!scope || scope.has(a.locationId)));
  const needle = q.trim().toLowerCase();
  const rows = active
    .filter((a) => inView(a, view))
    .filter((a) => !needle || [a.name, a.assetTag, a.category, a.serialNumber ?? "", locationPath(a.locationId, data.locations), locationCode(a.locationId, data.locations)].some((s) => s.toLowerCase().includes(needle)))
    .sort((a, b) => attention[a.condition] - attention[b.condition] || a.assetTag.localeCompare(b.assetTag));
  const n = (v: View) => active.filter((a) => inView(a, v)).length;
  const mayCreate = can(me.role, "asset.create");
  const href = (v: View) => `/inventar?${new URLSearchParams({ ...(ort ? { ort } : {}), ...(v !== "alle" ? { zustand: v } : {}) })}`;
  const views: (readonly [View, ReactNode])[] = [
    ["alle", <>Alle<Count n={n("alle")} /></>],
    ["handlung", <>Handlungsbedarf<Count n={n("handlung")} /></>],
    ["offen", <>Nie beurteilt<Count n={n("offen")} /></>],
    ["gut", "In Ordnung"],
  ];

  return (
    <>
      {place && <BackLink href={`/areal?ort=${place.id}`}>{place.name} auf dem Areal</BackLink>}
      <PageHeader title={place ? `Inventar · ${place.name}` : "Inventar"} eyebrow={place ? <span className="font-mono text-[13px]">{place.code}</span> : undefined}>
        {mayCreate && <LinkButton href={`/inventar/neu${ort ? `?ort=${ort}` : ""}`} variant="primary"><Icon name="plus" size={20} />Objekt erfassen</LinkButton>}
      </PageHeader>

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
        <ul aria-label="Objekte" className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
          {rows.map((a) => (
            <li key={a.id} className="flex items-stretch">
              <Link href={`/areal?ort=${a.locationId}`} title="Auf dem Areal zeigen" aria-label={`${locationPath(a.locationId, data.locations)} auf dem Areal zeigen`}
                className="hidden w-20 shrink-0 place-items-center font-mono text-[12px] font-medium text-muted hover:bg-selected hover:text-ink sm:grid">
                {locationCode(a.locationId, data.locations)}
              </Link>
              <Link href={`/inventar/objekt?id=${a.id}`} className="group flex min-h-16 min-w-0 flex-1 items-center gap-3 px-4 py-3 transition-colors duration-[120ms] hover:bg-selected sm:pl-0">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[16px] font-semibold">{a.name}</span>
                  <span className="block truncate text-[14px] text-muted"><span className="font-mono text-[13px]">{a.assetTag}</span> · {a.category} · {locationPath(a.locationId, data.locations)}</span>
                </span>
                <ConditionPill condition={a.condition} />
                <Icon name="chevron-right" size={20} className="hidden text-muted transition-transform duration-[120ms] group-hover:translate-x-0.5 sm:block" />
              </Link>
            </li>
          ))}
        </ul>
      ) : needle ? (
        <Empty title={`Nichts gefunden für «${q.trim()}»`} shape="07-zone">Versuch es mit der INV-Nummer oder der Raumnummer.</Empty>
      ) : active.length ? (
        <Empty title={{ alle: "", handlung: "Kein Handlungsbedarf", offen: "Alles beurteilt", gut: "Noch nichts in Ordnung gemeldet" }[view]} shape="07-zone">
          {view === "handlung" ? "Kein Objekt ist als mangelhaft oder unsicher beurteilt." : view === "offen" ? "Jedes Objekt hat einen Zustand." : "Beurteile Objekte vor Ort, dann erscheinen sie hier."}
        </Empty>
      ) : (
        <Empty title={place ? `In ${place.name} ist noch nichts erfasst` : "Noch keine Objekte"} shape="07-zone"
          action={mayCreate && <LinkButton href={`/inventar/neu${ort ? `?ort=${ort}` : ""}`} variant="primary">Erstes Objekt erfassen</LinkButton>}>
          Ein Objekt ist in unter einer Minute erfasst, mit Etikett und QR-Code.
        </Empty>
      )}
    </>
  );
}

export default function InventoryPage() {
  return <Suspense fallback={<Loading />}><Inventory /></Suspense>;
}
