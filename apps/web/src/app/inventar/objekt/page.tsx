"use client";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import QRCode from "qrcode";
import { useData } from "@/lib/app";
import { fmtDate, fmtDateTime, locationPath } from "@/lib/format";
import { useApp } from "@/lib/app";
import { Button, Card, ConditionPill, Empty, LinkButton, PageHeader, Section } from "@/components/ui";

function AssetDetail() {
  const id = useSearchParams().get("id") ?? "";
  const { members } = useApp();
  const data = useData(async (r) => {
    const asset = await r.asset(id);
    if (!asset) return null;
    const [events, locations] = await Promise.all([r.assetEvents(id), r.locations()]);
    return { asset, events, locations };
  }, [id]);
  const [qr, setQr] = useState<string | null>(null);
  const token = data?.asset.qrToken;
  useEffect(() => {
    if (!token) return;
    QRCode.toDataURL(`${window.location.origin}/scan?c=${token}`, { margin: 1, width: 320, errorCorrectionLevel: "M" }).then(setQr).catch(() => setQr(null));
  }, [token]);

  if (data === undefined) return <p className="text-muted" aria-busy="true">Lädt …</p>;
  if (data === null) return <Empty title="Objekt nicht gefunden">Der Code gehört zu keinem Objekt auf diesem Gerät.</Empty>;
  const { asset, events, locations } = data;
  const place = locationPath(asset.locationId, locations);
  return (
    <>
      <PageHeader title={asset.name} eyebrow={`${asset.assetTag} · ${place}`}>
        <LinkButton href={`/erfassen?asset=${asset.id}`} variant="primary">Meldung erfassen</LinkButton>
      </PageHeader>
      <div className="mb-8 grid gap-4 md:grid-cols-[1fr_auto]">
        <Card>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <ConditionPill condition={asset.condition} />
            <span className="text-[13px] text-muted">{asset.assessedAt ? `beurteilt am ${fmtDate(asset.assessedAt)}` : "Zustand noch nie beurteilt"}</span>
          </div>
          <dl className="grid grid-cols-2 gap-4 text-[14px]">
            <div><dt className="text-muted">Standort</dt><dd className="font-semibold">{place}</dd></div>
            <div><dt className="text-muted">Kategorie</dt><dd className="font-semibold">{asset.category}</dd></div>
            <div><dt className="text-muted">Seriennummer</dt><dd className="font-semibold">{asset.serialNumber ?? "Nicht erfasst"}</dd></div>
            <div><dt className="text-muted">Hersteller</dt><dd className="font-semibold">{asset.manufacturer ?? "Nicht erfasst"}</dd></div>
          </dl>
        </Card>
        <Card className="flex flex-col items-center gap-3">
          <div className="print-area flex items-center gap-4 rounded-xl bg-white p-3 text-[#202520]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {qr ? <img src={qr} alt={`QR-Code für ${asset.assetTag}`} width={120} height={120} /> : <div className="h-[120px] w-[120px] bg-[#e8e6df]" />}
            <div>
              <p className="text-[18px] font-extrabold tracking-tight">hält<span className="text-[#f96832]">.</span></p>
              <p className="font-mono text-[18px] font-bold">{asset.assetTag}</p>
              <p className="max-w-40 text-[12px]">{asset.name}</p>
            </div>
          </div>
          <Button onClick={() => window.print()}>Etikett drucken</Button>
        </Card>
      </div>
      <Section title="Historie">
        <ol className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
          {events.map((e) => (
            <li key={e.id} className="px-4 py-3 text-[14px]">
              <span className="font-semibold">{e.summary}</span>
              <span className="text-muted"> · {members.find((m) => m.id === e.actorId)?.displayName ?? "Unbekannt"} · {fmtDateTime(e.createdAt)}</span>
            </li>
          ))}
        </ol>
      </Section>
    </>
  );
}
export default function AssetPage() {
  return <Suspense fallback={<p className="text-muted">Lädt …</p>}><AssetDetail /></Suspense>;
}
