"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { can, conditionLabel, type Asset, type Condition } from "@haelt/domain";
import { useApp, useData } from "@/lib/app";
import { Button, Empty, Field, inputCls, LinkButton, Notice, PageHeader } from "@/components/ui";
import { LocationSelect } from "@/components/location-select";

export default function NewAssetPage() {
  const { repo, me, refresh } = useApp();
  const router = useRouter();
  const locations = useData((r) => r.locations());
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [locationId, setLocationId] = useState("");
  const [condition, setCondition] = useState<Condition>("unknown");
  const [serial, setSerial] = useState("");
  const [dup, setDup] = useState<Asset | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    repo.findDuplicateSerial(serial).then((a) => { if (alive) setDup(a ?? null); });
    return () => { alive = false; };
  }, [repo, serial]);

  if (!can(me.role, "asset.create")) return <Empty title="Keine Berechtigung">Objekte erfasst die Hauswartung. Du kannst jederzeit eine Meldung erfassen.</Empty>;
  if (!locations) return <p className="text-muted" aria-busy="true">Lädt …</p>;

  const save = async () => {
    const res = await repo.createAsset({ name, category, locationId, condition, serialNumber: serial || null, manufacturer: null, notes: null }, me);
    if (!res.ok) { setError(res.message ?? "Das Objekt konnte nicht gespeichert werden."); return; }
    refresh();
    router.push(`/inventar/objekt?id=${res.value.id}`);
  };
  return (
    <form className="max-w-xl" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <PageHeader title="Objekt erfassen" eyebrow="Inventar" />
      {error && <Notice tone="danger">{error}</Notice>}
      <Field label="Name"><input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="z. B. Leiter, 3-teilig" required autoFocus /></Field>
      <Field label="Kategorie"><input className={inputCls} value={category} onChange={(e) => setCategory(e.target.value)} placeholder="z. B. Sportgerät, Technik, Mobiliar" required /></Field>
      <Field label="Standort"><LocationSelect locations={locations} value={locationId} onChange={setLocationId} /></Field>
      <Field label="Zustand" hint="«Nicht geprüft» ist eine ehrliche Antwort.">
        <select className={inputCls} value={condition} onChange={(e) => setCondition(e.target.value as Condition)}>
          {(["unknown", "good", "fair", "poor", "unsafe"] as const).map((c) => <option key={c} value={c}>{conditionLabel[c]}</option>)}
        </select>
      </Field>
      <Field label="Seriennummer (freiwillig)"><input className={inputCls} value={serial} onChange={(e) => setSerial(e.target.value)} /></Field>
      {dup && <Notice tone="warning">Diese Seriennummer gehört bereits zu <Link className="font-semibold underline" href={`/inventar/objekt?id=${dup.id}`}>{dup.name} ({dup.assetTag})</Link>. Speichere nur, wenn es wirklich ein zweites Objekt ist.</Notice>}
      <div className="flex gap-2"><Button variant="primary" type="submit">Speichern und Etikett erzeugen</Button><LinkButton href="/inventar">Abbrechen</LinkButton></div>
    </form>
  );
}
