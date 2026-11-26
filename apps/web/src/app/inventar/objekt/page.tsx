"use client";
import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import QRCode from "qrcode";
import { can, type Asset, type Condition } from "@a-real/domain";
import { useApp, useData } from "@/lib/app";
import { pushRecent, RECENT_ASSETS } from "@/lib/recent";
import { fmtDate, fmtDateTime, locationCode, locationPath } from "@/lib/format";
import { isTerminal } from "@/components/order-row";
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
  const token = data?.asset.qrToken;
  useEffect(() => { if (data?.asset) pushRecent(RECENT_ASSETS, data.asset.id); }, [data?.asset]);
  useEffect(() => {
    if (!token) return;
    // Echte, scanbare Adresse; Ground auf Weiss für zuverlässigen Kontrast.
    QRCode.toDataURL(`${window.location.origin}/scan?c=${token}`, { margin: 0, width: 320, errorCorrectionLevel: "M", color: { dark: "#0B2D24", light: "#FFFFFF" } })
      .then(setQr).catch(() => setQr(null));
  }, [token]);

  if (data === undefined) return <Loading />;
  if (data === null) return <Empty title="Objekt nicht gefunden" action={<BackLink href="/inventar">Zum Inventar</BackLink>}>Der Code gehört zu keinem Objekt auf diesem Gerät.</Empty>;
  const { asset, events, locations, orders } = data;
  const place = locationPath(asset.locationId, locations);
  const mayAssess = can(me.role, "asset.edit");
  return (
    <>
      <BackLink href={`/inventar?ort=${asset.locationId}`}>Inventar · {locations.find((l) => l.id === asset.locationId)?.name}</BackLink>
      <PageHeader title={asset.name}
        eyebrow={<Link href={`/areal?ort=${asset.locationId}`} title="Auf dem Areal zeigen" className="inline-flex min-h-9 items-center gap-1.5 underline decoration-line underline-offset-4 hover:text-ink hover:decoration-ink">
          <Icon name="pin" size={16} /><span className="font-mono text-[13px]">{locationCode(asset.locationId, locations)}</span> · {place}
        </Link>}>
        <ConditionPill condition={asset.condition} />
      </PageHeader>

      <div className="mb-10 grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-4">
          {mayAssess ? <Assess asset={asset} /> : (
            <Card>
              <p className="mb-3 text-[15px]">Stimmt etwas nicht? Melde es, die Hauswartung kümmert sich darum.</p>
              <LinkButton href={`/meldungen/neu?asset=${asset.id}`} variant="primary"><Icon name="message" size={20} />Problem melden</LinkButton>
            </Card>
          )}

          {orders.length > 0 && (
            <Card className="!p-0">
              <h2 className="px-4 pb-2 pt-4 text-[13px] font-semibold md:px-6">Offen an diesem Objekt</h2>
              <ul>
                {orders.map((o) => (
                  <li key={o.id} className="border-t border-line">
                    <Link href={`/auftraege/detail?id=${o.id}`} className="flex min-h-14 items-center gap-3 px-4 py-2 hover:bg-selected md:px-6">
                      <span className="min-w-0 flex-1 truncate font-semibold">{o.title}</span>
                      <StatusPill status={o.status} /><Icon name="chevron-right" size={20} className="text-muted" />
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <Card>
            <Facts items={[
              ["Inventar-ID", <span key="t" className="font-mono text-[15px]">{asset.assetTag}</span>],
              ["Kategorie", asset.category],
              ["Zuletzt beurteilt", asset.assessedAt ? fmtDate(asset.assessedAt) : <span key="a" className="font-normal text-muted">Noch nie</span>],
              ["Seriennummer", asset.serialNumber ? <span key="s" className="font-mono text-[14px]">{asset.serialNumber}</span> : <span key="s" className="font-normal text-muted">Nicht erfasst</span>],
              ["Hersteller", asset.manufacturer ?? <span key="h" className="font-normal text-muted">Nicht erfasst</span>],
            ]} />
          </Card>
        </div>

        <Card className="flex flex-col items-start gap-4 self-start">
          <h2 className="text-[13px] font-semibold">Etikett</h2>
          {/* Inventaretikett: Signet, echte Inventar-ID, echter QR-Code, lesbare Bezeichnung */}
          <div className="print-area flex w-[300px] max-w-full items-stretch gap-4 rounded-md border border-line bg-white p-4 text-[#0B2D24]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {qr ? <img src={qr} alt={`QR-Code für ${asset.assetTag}`} width={112} height={112} className="shrink-0" /> : <div className="h-[112px] w-[112px] shrink-0 bg-concrete" />}
            <div className="flex min-w-0 flex-col">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/brand/logos/mark-ground.svg" alt="a—real" width={24} height={24} />
              <p className="mt-auto font-mono text-[18px] font-medium leading-tight">{asset.assetTag}</p>
              <p className="line-clamp-2 text-[12px] leading-snug">{asset.name}</p>
            </div>
          </div>
          <Button onClick={() => window.print()}><Icon name="export" size={20} />Etikett drucken</Button>
          <p className="text-[13px] text-muted">Wer den Code scannt, landet direkt hier, ohne zu suchen.</p>
        </Card>
      </div>

      <Section title="Historie">
        <Timeline empty="Noch keine Einträge."
          items={events.map((e) => ({ id: e.id, title: e.summary, meta: `${members.find((m) => m.id === e.actorId)?.displayName ?? "Unbekannt"} · ${fmtDateTime(e.createdAt)}` }))} />
      </Section>
    </>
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
    if (!res.ok) { setError(res.message ?? "Der Zustand konnte nicht gespeichert werden."); return; }
    setSaved(pick); setPick(null); setNote(""); refresh();
  };
  const bad = (c: Condition | null) => c === "poor" || c === "unsafe";
  return (
    <Card>
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[17px] font-semibold">Zustand beurteilen</h2>
        <span className="text-[14px] text-muted">{asset.assessedAt ? `zuletzt am ${fmtDate(asset.assessedAt)}` : "noch nie beurteilt"}</span>
      </div>
      {error && <Notice tone="danger">{error}</Notice>}
      {saved && !pick && (
        <Notice tone={bad(saved) ? "warning" : "info"}>
          Gespeichert. {bad(saved) ? <>Soll daraus ein Auftrag werden? <Link className="font-semibold underline underline-offset-4" href={`/meldungen/neu?asset=${asset.id}`}>Problem melden</Link></> : "Steht in der Historie."}
        </Notice>
      )}
      <ConditionPicker label="Wie ist es jetzt?" value={pick} onChange={(c) => { setPick(c); setSaved(null); }} disabled={busy} />
      {pick && (
        <div className="motion-safe:animate-[ar-rise_200ms_cubic-bezier(0.2,0,0,1)]">
          <Field label="Bemerkung" hint={bad(pick) ? "Was genau? Hilft bei der Reparatur." : "Freiwillig."}>
            <input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} placeholder={bad(pick) ? "z. B. Gurt ausgefranst" : ""} />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" disabled={busy} onClick={() => void save()} className={cx("w-full sm:w-auto")}>{busy ? "Wird gespeichert …" : "Zustand speichern"}</Button>
            {bad(pick) && <LinkButton href={`/meldungen/neu?asset=${asset.id}`} className="w-full sm:w-auto"><Icon name="message" size={20} />Gleich als Problem melden</LinkButton>}
          </div>
        </div>
      )}
      {!pick && <LinkButton href={`/meldungen/neu?asset=${asset.id}`} variant="quiet" className="-ml-3"><Icon name="message" size={20} />Problem melden</LinkButton>}
    </Card>
  );
}

export default function AssetPage() {
  return <Suspense fallback={<Loading />}><AssetDetail /></Suspense>;
}
