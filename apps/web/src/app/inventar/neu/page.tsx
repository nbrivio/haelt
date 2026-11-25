"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { can, type Asset, type Condition } from "@a-real/domain";
import { useApp, useData } from "@/lib/app";
import { BackLink, Button, cx, Empty, Field, inputCls, LinkButton, Loading, Notice, PageHeader } from "@/components/ui";
import { LocationPicker } from "@/components/location-select";
import { ConditionPicker } from "@/components/condition";

const CATEGORIES = ["Sportgerät", "Spielgerät", "Mobiliar", "Technik", "Werkzeug", "Reinigung", "Küche", "Aussenanlage"];

export default function NewAssetPage() {
  const { repo, me, refresh } = useApp();
  const router = useRouter();
  const locations = useData((r) => r.locations());
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [locationId, setLocationId] = useState(() => (typeof window === "undefined" ? "" : new URLSearchParams(window.location.search).get("ort") ?? ""));
  const [condition, setCondition] = useState<Condition>("unknown");
  const [serial, setSerial] = useState("");
  const [dup, setDup] = useState<Asset | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    repo.findDuplicateSerial(serial).then((a) => { if (alive) setDup(a ?? null); });
    return () => { alive = false; };
  }, [repo, serial]);

  if (!can(me.role, "asset.create")) return <Empty title="Objekte erfasst die Hauswartung" action={<LinkButton href="/meldungen/neu" variant="primary">Meldung erfassen</LinkButton>}>Du kannst jederzeit melden, was dir auffällt.</Empty>;
  if (!locations) return <Loading />;

  const save = async () => {
    const res = await repo.createAsset({ name, category, locationId, condition, serialNumber: serial || null, manufacturer: null, notes: null }, me);
    if (!res.ok) { setError(res.message ?? "Das Objekt konnte nicht gespeichert werden."); return; }
    refresh();
    router.push(`/inventar/objekt?id=${res.value.id}`);
  };
  return (
    <form className="max-w-xl" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <BackLink href="/inventar">Inventar</BackLink>
      <PageHeader title="Objekt erfassen" />
      {error && <Notice tone="danger">{error}</Notice>}
      <Field label="Name"><input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="z. B. Leiter, 3-teilig" required autoFocus /></Field>
      <fieldset className="mb-5">
        <legend className="mb-1.5 text-[14px] font-medium">Kategorie</legend>
        <div className="mb-2 flex flex-wrap gap-1.5">
          {CATEGORIES.map((c) => (
            <button key={c} type="button" aria-pressed={category === c} onClick={() => setCategory(c)}
              className={cx("inline-flex min-h-10 items-center rounded-full border px-3 text-[14px] font-medium transition-colors duration-[120ms]", category === c ? "border-primary bg-primary text-on-primary" : "border-line bg-surface hover:bg-selected")}>{c}</button>
          ))}
        </div>
        <input className={inputCls} value={category} onChange={(e) => setCategory(e.target.value)} placeholder="oder eigene Kategorie" aria-label="Eigene Kategorie" list="ar-categories" required />
      </fieldset>
      <LocationPicker locations={locations} value={locationId} onChange={setLocationId} />
      <ConditionPicker value={condition} onChange={setCondition} withUnknown />
      <Field label="Seriennummer" hint="Freiwillig. Hilft, Doppelerfassungen zu erkennen."><input className={inputCls} value={serial} onChange={(e) => setSerial(e.target.value)} /></Field>
      {dup && <Notice tone="warning">Diese Seriennummer gehört bereits zu <Link className="font-semibold underline underline-offset-4" href={`/inventar/objekt?id=${dup.id}`}>{dup.name} ({dup.assetTag})</Link>. Speichere nur, wenn es wirklich ein zweites Objekt ist.</Notice>}
      <datalist id="ar-categories">{CATEGORIES.map((c) => <option key={c} value={c} />)}</datalist>
      <div className="flex flex-wrap gap-2"><Button variant="primary" type="submit">Speichern und Etikett erzeugen</Button><LinkButton href="/inventar" variant="quiet">Abbrechen</LinkButton></div>
    </form>
  );
}
