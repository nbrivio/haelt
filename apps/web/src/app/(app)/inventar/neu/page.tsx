"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { can, type Asset, type Condition } from "@a-real/domain";
import { useApp, useData } from "@/lib/app";
import { BackLink, Button, cx, Empty, Field, inputCls, LinkButton, Loading, Notice, PageHeader } from "@/components/ui";
import { LocationPicker } from "@/components/location-select";
import { ConditionPicker } from "@/components/condition";
import { ASSET_CATEGORIES } from "@/lib/categories";

const CATEGORIES = ASSET_CATEGORIES;

export default function NewAssetPage() {
  const { repo, me, refresh } = useApp();
  const router = useRouter();
  const locations = useData((r) => r.locations());
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [maker, setMaker] = useState("");
  const [locationId, setLocationId] = useState(() => (typeof window === "undefined" ? "" : new URLSearchParams(window.location.search).get("ort") ?? ""));
  const [condition, setCondition] = useState<Condition>("unknown");
  const [serial, setSerial] = useState("");
  const [year, setYear] = useState("");
  const [span, setSpan] = useState("");
  const [dup, setDup] = useState<Asset | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    repo.findDuplicateSerial(serial).then((a) => { if (alive) setDup(a ?? null); });
    return () => { alive = false; };
  }, [repo, serial]);

  if (!can(me.role, "asset.create")) return <Empty title="Objekte erfasst die Hauswartung" action={<LinkButton href="/meldungen/neu" variant="primary">Melden</LinkButton>} />;
  if (!locations) return <Loading />;

  const save = async () => {
    const res = await repo.createAsset({ name, category, locationId, condition, serialNumber: serial || null, manufacturer: maker.trim() || null, notes: null, acquiredYear: year.trim() ? Number(year) : null, lifespanYears: span.trim() ? Number(span) : null }, me);
    if (!res.ok) { setError(res.message ?? "Nicht gespeichert."); return; }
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
        <legend className="mb-1.5 text-[13.5px] font-medium">Kategorie</legend>
        <div className="mb-2 flex flex-wrap gap-1.5">
          {CATEGORIES.map((c) => (
            <button key={c} type="button" aria-pressed={category === c} onClick={() => setCategory(c)}
              className={cx("inline-flex min-h-10 items-center rounded-full border px-3 text-[13.5px] font-medium transition-colors duration-[120ms]", category === c ? "border-primary bg-primary text-on-primary" : "border-line bg-surface hover:bg-selected")}>{c}</button>
          ))}
        </div>
        <input className={inputCls} value={category} onChange={(e) => setCategory(e.target.value)} placeholder="oder eigene Kategorie" aria-label="Eigene Kategorie" list="ar-categories" required />
      </fieldset>
      <LocationPicker locations={locations} value={locationId} onChange={setLocationId} />
      <ConditionPicker value={condition} onChange={setCondition} withUnknown />
      <div className="grid grid-cols-2 gap-3">
        <Field label="Anschaffung (Jahr)" hint="Freiwillig."><input className={cx(inputCls, "tnum")} inputMode="numeric" pattern="[0-9]{4}" maxLength={4} value={year} onChange={(e) => setYear(e.target.value)} placeholder="2016" /></Field>
        <Field label="Nutzungsdauer (Jahre)" hint="Freiwillig."><input className={cx(inputCls, "tnum")} inputMode="numeric" pattern="[0-9]{1,2}" maxLength={2} value={span} onChange={(e) => setSpan(e.target.value)} placeholder="10" /></Field>
      </div>
      <Field label="Hersteller" hint="Freiwillig."><input className={inputCls} value={maker} onChange={(e) => setMaker(e.target.value)} maxLength={120} /></Field>
      <Field label="Seriennummer" hint="Freiwillig."><input className={inputCls} value={serial} onChange={(e) => setSerial(e.target.value)} /></Field>
      {dup && <Notice tone="warning">Diese Seriennummer gehört bereits zu <Link className="font-semibold underline underline-offset-4" href={`/inventar/objekt?id=${dup.id}`}>{dup.name} ({dup.assetTag})</Link>. Nur speichern, wenn es ein zweites Objekt ist.</Notice>}
      <datalist id="ar-categories">{CATEGORIES.map((c) => <option key={c} value={c} />)}</datalist>
      <div className="flex flex-wrap gap-2"><Button variant="primary" type="submit">Speichern</Button><LinkButton href="/inventar" variant="quiet">Abbrechen</LinkButton></div>
    </form>
  );
}
