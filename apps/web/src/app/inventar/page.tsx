"use client";
import { useState } from "react";
import { can } from "@haelt/domain";
import { useApp, useData } from "@/lib/app";
import { locationPath } from "@/lib/format";
import { ConditionPill, Empty, inputCls, LinkButton, List, PageHeader, RowLink } from "@/components/ui";

export default function InventoryPage() {
  const { me } = useApp();
  const [q, setQ] = useState("");
  const data = useData(async (r) => ({ assets: await r.assets(), locations: await r.locations() }));
  if (!data) return <p className="text-muted" aria-busy="true">Lädt …</p>;
  const needle = q.trim().toLowerCase();
  const rows = data.assets.filter((a) => !needle || [a.name, a.assetTag, a.category, a.serialNumber ?? "", locationPath(a.locationId, data.locations)].some((s) => s.toLowerCase().includes(needle)));
  return (
    <>
      <PageHeader title="Inventar" eyebrow={`${data.assets.length} Objekte`}>
        <LinkButton href="/scan">Scannen</LinkButton>
        {can(me.role, "asset.create") && <LinkButton href="/inventar/neu" variant="primary">Objekt erfassen</LinkButton>}
      </PageHeader>
      <label className="mb-4 block">
        <span className="sr-only">Inventar durchsuchen</span>
        <input className={inputCls} type="search" placeholder="Name, Nummer, Raum oder Seriennummer" value={q} onChange={(e) => setQ(e.target.value)} />
      </label>
      {rows.length ? (
        <List>{rows.map((a) => <RowLink key={a.id} href={`/inventar/objekt?id=${a.id}`} title={a.name} meta={`${a.assetTag} · ${locationPath(a.locationId, data.locations)}`}><ConditionPill condition={a.condition} /></RowLink>)}</List>
      ) : data.assets.length ? <Empty title="Kein Treffer">Prüfe die Schreibweise oder suche nach der Inventarnummer.</Empty>
        : <Empty title="Noch keine Objekte">Erfasse das erste Objekt in unter einer Minute.</Empty>}
    </>
  );
}
