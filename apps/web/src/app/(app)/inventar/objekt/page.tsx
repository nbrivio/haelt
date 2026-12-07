"use client";
import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import QRCode from "qrcode";
import { can, replacement, replacementLabel, type Asset, type Condition, type Location } from "@a-real/domain";
import { useApp, useData } from "@/lib/app";
import { pushRecent, RECENT_ASSETS } from "@/lib/recent";
import { fmtDate, fmtDateTime, locationCode, locationPath } from "@/lib/format";
import { isTerminal } from "@/components/order-row";
import { LocationPicker } from "@/components/location-select";
import { ASSET_CATEGORIES } from "@/lib/categories";
import { ConditionPicker } from "@/components/condition";
import { BackLink, Button, Card, ConditionPill, cx, Empty, Facts, Field, Icon, inputCls, LinkButton, Loading, Notice, PageHeader, Section, StatusPill, Timeline } from "@/components/ui";

function AssetDetail() {
  const id = useSearchParams().get("id") ?? "";
  const { members, me } = useApp();
  const data = useData(async (r) => {
    const asset = await r.asset(id);
    if (!asset) return null;
    const [events, locations, orders] = await Promise.all([r.assetEvents(id), r.locations(), r.orders()]);
    return { asset, events, locations, orders: orders.filter((o) => o.assetId === id && !isTerminal(o)) };
  }, [id]);
  const [qr, setQr] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const token = data?.asset.qrToken;
  useEffect(() => { if (data?.asset) pushRecent(RECENT_ASSETS, data.asset.id); }, [data?.asset]);
  useEffect(() => {
    if (!token) return;
    // Echte, scanbare Adresse; Ground auf Weiss für zuverlässigen Kontrast.
    QRCode.toDataURL(`${window.location.origin}/scan?c=${token}`, { margin: 0, width: 320, errorCorrectionLevel: "M", color: { dark: "#0B2D24", light: "#FFFFFF" } })
      .then(setQr).catch(() => setQr(null));
  }, [token]);

  if (data === undefined) return <Loading />;
  if (data === null) return <Empty title="Objekt nicht gefunden" action={<BackLink href="/inventar">Zum Inventar</BackLink>}>Auf diesem Gerät nicht vorhanden.</Empty>;
  const { asset, events, locations, orders } = data;
  const place = locationPath(asset.locationId, locations);
  const mayAssess = can(me.role, "asset.edit");
  const life = replacement(asset);
  const until = asset.acquiredYear != null && asset.lifespanYears != null ? asset.acquiredYear + asset.lifespanYears : null;
  return (
    <>
      <BackLink href={`/inventar?ort=${asset.locationId}`}>Inventar · {locations.find((l) => l.id === asset.locationId)?.name}</BackLink>
      <PageHeader title={asset.name}
        eyebrow={<Link href={`/areal?ort=${asset.locationId}`} title="Auf dem Areal zeigen" className="inline-flex min-h-9 items-center gap-1.5 underline decoration-line underline-offset-4 hover:text-ink hover:decoration-ink">
          <Icon name="pin" size={16} /><span className="font-mono text-[12.5px]">{locationCode(asset.locationId, locations)}</span> · {place}
        </Link>}>
        {life && <span className={cx("text-[13.5px]", life.state === "due" ? "font-semibold" : "text-muted")}>{replacementLabel(life)}</span>}
        <ConditionPill condition={asset.condition} />
      </PageHeader>

      <div className="mb-10 grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-4">
          {mayAssess ? <Assess asset={asset} /> : (
            <Card>
              <LinkButton href={`/meldungen/neu?asset=${asset.id}`} variant="primary"><Icon name="plus" size={20} />Melden</LinkButton>
            </Card>
          )}

          {orders.length > 0 && (
            <Card className="!p-0">
              <h2 className="px-4 pb-2 pt-4 text-[13.5px] font-medium text-muted md:px-6">Offene Aufträge</h2>
              <ul>
                {orders.map((o) => (
                  <li key={o.id} className="border-t border-line">
                    <Link href={`/auftraege/detail?id=${o.id}`} className="flex min-h-14 items-center gap-3 px-4 py-2 hover:bg-selected md:px-6">
                      <span className="min-w-0 flex-1 font-semibold">{o.title}</span>
                      <StatusPill status={o.status} /><Icon name="chevron-right" size={20} className="text-muted" />
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <Card>
            {editing ? <Edit asset={asset} locations={locations} onClose={() => setEditing(false)} /> : <>
            <Facts items={[
              ["Inventar-ID", <span key="t" className="font-mono text-[14.5px]">{asset.assetTag}</span>],
              ["Kategorie", asset.category],
              ["Zuletzt beurteilt", asset.assessedAt ? fmtDate(asset.assessedAt) : <span key="a" className="font-normal text-muted">Noch nie</span>],
              ["Seriennummer", asset.serialNumber ? <span key="s" className="font-mono text-[13.5px]">{asset.serialNumber}</span> : <span key="s" className="font-normal text-muted">Nicht erfasst</span>],
              ["Hersteller", asset.manufacturer ?? <span key="h" className="font-normal text-muted">Nicht erfasst</span>],
              ["Anschaffung", asset.acquiredYear != null ? <span key="y" className="tnum">{asset.acquiredYear}</span> : <span key="y" className="font-normal text-muted">Nicht erfasst</span>],
              ["Nutzungsdauer", asset.lifespanYears != null ? <span key="l" className="tnum">{asset.lifespanYears} Jahre{until ? ` · bis ${until}` : ""}</span> : <span key="l" className="font-normal text-muted">Nicht erfasst</span>],
            ]} />
            {asset.notes && <p className="mt-5 whitespace-pre-line border-t border-line pt-4 text-[14.5px] leading-relaxed"><span className="mb-1 block text-[13.5px] font-medium text-muted">Notiz</span>{asset.notes}</p>}
            {mayAssess && <Button variant="quiet" className="-ml-3 mt-3" onClick={() => setEditing(true)}><Icon name="edit" size={20} />Angaben bearbeiten</Button>}
            </>}
          </Card>
        </div>

        <Card className="flex flex-col items-start gap-4 self-start">
          <h2 className="text-[13.5px] font-medium text-muted">Etikett</h2>
          {/* Inventaretikett: Signet, echte Inventar-ID, echter QR-Code, lesbare Bezeichnung */}
          <div className="print-area flex w-[300px] max-w-full items-stretch gap-4 rounded-md border border-line bg-white p-4 text-print-ink">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {qr ? <img src={qr} alt={`QR-Code für ${asset.assetTag}`} width={112} height={112} className="shrink-0" /> : <div className="h-[112px] w-[112px] shrink-0 bg-stage-text" />}
            <div className="flex min-w-0 flex-col">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/brand/logos/mark-ground.svg" alt="a—real" width={24} height={24} />
              <p className="mt-auto font-mono text-[17px] font-medium leading-tight">{asset.assetTag}</p>
              <p className="line-clamp-2 text-[12px] leading-snug">{asset.name}</p>
            </div>
          </div>
          <Button onClick={() => window.print()}><Icon name="export" size={20} />Etikett drucken</Button>
        </Card>
      </div>

      <Section title="Historie">
        <Timeline empty="Keine Einträge."
          items={events.map((e) => ({ id: e.id, title: e.summary, meta: `${members.find((m) => m.id === e.actorId)?.displayName ?? "Unbekannt"} · ${fmtDateTime(e.createdAt)}` }))} />
      </Section>
    </>
  );
}

/**
 * Angaben bearbeiten: alles, was oben steht, lässt sich hier ändern. Der Zustand hat seine eigene Beurteilung,
 * die Inventar-ID bleibt, weil sie auf dem Etikett steht.
 */
function Edit({ asset, locations, onClose }: { asset: Asset; locations: Location[]; onClose(): void }) {
  const { repo, me, refresh } = useApp();
  const [name, setName] = useState(asset.name);
  const [category, setCategory] = useState(asset.category);
  const [locationId, setLocationId] = useState(asset.locationId);
  const [maker, setMaker] = useState(asset.manufacturer ?? "");
  const [serial, setSerial] = useState(asset.serialNumber ?? "");
  const [year, setYear] = useState(asset.acquiredYear != null ? String(asset.acquiredYear) : "");
  const [span, setSpan] = useState(asset.lifespanYears != null ? String(asset.lifespanYears) : "");
  const [notes, setNotes] = useState(asset.notes ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const num = (v: string) => (v.trim() ? Number(v) : null);
  const save = async () => {
    setBusy(true); setError(null);
    const res = await repo.editAsset(asset.id, asset.version, { name, category, locationId, serialNumber: serial.trim() || null, manufacturer: maker.trim() || null, notes: notes.trim() || null, acquiredYear: num(year), lifespanYears: num(span) }, me);
    setBusy(false);
    if (res.ok) { onClose(); refresh(); } else setError(res.message ?? "Nicht gespeichert.");
  };
  return (
    <form className="motion-safe:animate-[ar-rise_200ms_cubic-bezier(0.2,0,0,1)]" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <h2 className="mb-5 font-display text-[20px] font-medium leading-tight tracking-[-0.02em]">Angaben bearbeiten</h2>
      {error && <Notice tone="danger">{error}</Notice>}
      <div className="grid gap-x-3 sm:grid-cols-2">
        <Field label="Name"><input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} required maxLength={160} autoFocus /></Field>
        <Field label="Kategorie"><input className={inputCls} value={category} onChange={(e) => setCategory(e.target.value)} required maxLength={80} list="ar-categories" /></Field>
      </div>
      <datalist id="ar-categories">{ASSET_CATEGORIES.map((c) => <option key={c} value={c} />)}</datalist>
      <LocationPicker locations={locations} value={locationId} onChange={setLocationId} label="Standort" />
      <div className="grid gap-x-3 sm:grid-cols-2">
        <Field label="Hersteller"><input className={inputCls} value={maker} onChange={(e) => setMaker(e.target.value)} maxLength={120} placeholder="z. B. Alder + Eisenhut" /></Field>
        <Field label="Seriennummer"><input className={cx(inputCls, "font-mono")} value={serial} onChange={(e) => setSerial(e.target.value)} maxLength={120} /></Field>
        <Field label="Anschaffung (Jahr)"><input className={cx(inputCls, "tnum")} inputMode="numeric" pattern="[0-9]{4}" maxLength={4} value={year} onChange={(e) => setYear(e.target.value)} placeholder="2016" /></Field>
        <Field label="Nutzungsdauer (Jahre)"><input className={cx(inputCls, "tnum")} inputMode="numeric" pattern="[0-9]{1,2}" maxLength={2} value={span} onChange={(e) => setSpan(e.target.value)} placeholder="10" /></Field>
      </div>
      <Field label="Notiz" hint="Zum Beispiel wo das Prüfbuch liegt oder wer den Service macht."><textarea className={cx(inputCls, "min-h-24 py-3")} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={4000} /></Field>
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" type="submit" disabled={busy || !name.trim() || !category.trim()}>{busy ? "Speichert …" : "Speichern"}</Button>
        <Button variant="quiet" onClick={onClose}>Abbrechen</Button>
      </div>
    </form>
  );
}

/** Zustand vor Ort beurteilen: ein Tipp. Bei Mangel direkt weiter zur Meldung. */
function Assess({ asset }: { asset: Asset }) {
  const { repo, me, refresh } = useApp();
  const [pick, setPick] = useState<Condition | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<Condition | null>(null);
  const save = async () => {
    if (!pick) return;
    setBusy(true); setError(null);
    const res = await repo.assessAsset(asset.id, asset.version, pick, note, me);
    setBusy(false);
    if (!res.ok) { setError(res.message ?? "Nicht gespeichert."); return; }
    setSaved(pick); setPick(null); setNote(""); refresh();
  };
  const bad = (c: Condition | null) => c === "poor" || c === "unsafe";
  return (
    <Card>
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-[20px] font-medium leading-tight tracking-[-0.02em]">Zustand</h2>
        <span className="tnum text-[13.5px] text-muted">{asset.assessedAt ? `beurteilt ${fmtDate(asset.assessedAt)}` : "nie beurteilt"}</span>
      </div>
      {error && <Notice tone="danger">{error}</Notice>}
      {saved && !pick && (
        <Notice tone={bad(saved) ? "warning" : "info"}>
          Gespeichert.{bad(saved) && <> <Link className="font-semibold underline underline-offset-4" href={`/meldungen/neu?asset=${asset.id}`}>Melden</Link></>}
        </Notice>
      )}
      <ConditionPicker label="Zustand heute" value={pick} onChange={(c) => { setPick(c); setSaved(null); }} disabled={busy} />
      {pick && (
        <div className="motion-safe:animate-[ar-rise_200ms_cubic-bezier(0.2,0,0,1)]">
          <Field label="Bemerkung" hint={bad(pick) ? undefined : "Freiwillig."}>
            <input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} placeholder={bad(pick) ? "z. B. Gurt ausgefranst" : ""} />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" disabled={busy} onClick={() => void save()} className={cx("w-full sm:w-auto")}>{busy ? "Speichert …" : "Speichern"}</Button>
            {bad(pick) && <LinkButton href={`/meldungen/neu?asset=${asset.id}`} className="w-full sm:w-auto"><Icon name="plus" size={20} />Melden</LinkButton>}
          </div>
        </div>
      )}
      {!pick && <LinkButton href={`/meldungen/neu?asset=${asset.id}`} variant="quiet" className="-ml-3"><Icon name="plus" size={20} />Melden</LinkButton>}
    </Card>
  );
}

export default function AssetPage() {
  return <Suspense fallback={<Loading />}><AssetDetail /></Suspense>;
}
