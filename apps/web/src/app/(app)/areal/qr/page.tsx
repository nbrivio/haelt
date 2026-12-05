"use client";
import QRCode from "qrcode";
import { useEffect, useMemo, useState } from "react";
import { can, type Location } from "@a-real/domain";
import { useApp, useData } from "@/lib/app";
import { reportUrl } from "@/lib/melden";
import { BackLink, Button, cx, Empty, Icon, listCls, Loading, Notice, PageHeader, Section } from "@/components/ui";

/**
 * QR für Meldungen von aussen (ADR 0022): Die Leitung schaltet pro Raum oder Gebäude einen QR ein und druckt Etiketten.
 * Lehrpersonen scannen an der Tür und melden ohne Konto. Ausschalten macht den alten QR sofort ungültig.
 */
export default function QrPage() {
  const { me, team, org } = useApp();
  const data = useData((r) => r.locations());
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { repo, refresh } = useApp();
  const places = useMemo(() => order(data ?? []), [data]);
  if (!data) return <Loading />;
  if (!can(me.role, "location.qr")) return <Empty title="QR für Meldungen richtet die Leitung ein" action={<BackLink href="/areal">Zum Areal</BackLink>} />;
  const active = places.filter((p) => p.loc.reportToken);
  const toggle = async (l: Location) => {
    setBusy(l.id); setError(null);
    const res = await repo.setReportToken(l.id, l.version, !l.reportToken, me);
    setBusy(null);
    if (res.ok) refresh(); else setError(res.message ?? "Nicht gespeichert.");
  };
  return (
    <>
      <div className="print:hidden">
        <BackLink href="/areal">Areal</BackLink>
        <PageHeader title="QR für Meldungen" eyebrow={org.name}>
          {active.length > 0 && <Button variant="primary" onClick={() => window.print()}><Icon name="export" size={20} />{active.length} {active.length === 1 ? "Etikett" : "Etiketten"} drucken</Button>}
        </PageHeader>
        <p className="mb-6 max-w-2xl text-[16px]">Lehrpersonen und Verwaltung scannen den QR an der Tür und melden ohne Konto: Ort steht fest, Foto freiwillig, Stand per Link. Die Meldung landet im Eingang bei den Aufträgen, mit «Von aussen».</p>
        {!team && <Notice tone="warning">Demo: Die Etiketten lassen sich ansehen, Meldungen darüber kommen aber erst mit einem echten Team an.</Notice>}
        {error && <Notice tone="danger">{error}</Notice>}
        <p className="mb-5 max-w-2xl text-[13.5px] text-muted">Derselbe Code dient dem Team als Reinigungsnachweis: in a—real scannen und «Gereinigt» tippen. Lehrpersonen ohne Konto landen wie bisher beim Melden.</p>
        <Section title="Orte" aside={`${active.length} aktiv`}>
          <ul className={listCls}>
            {places.map(({ loc, depth }) => (
              <li key={loc.id} className="flex items-center gap-3 py-2 pr-1" style={{ paddingLeft: 12 + depth * 20 }}>
                <span className="w-16 shrink-0 font-mono text-[12px] text-muted">{loc.code}</span>
                <span className={cx("min-w-0 flex-1 truncate", depth === 0 ? "font-semibold" : "font-medium")}>{loc.name}</span>
                <button type="button" role="switch" aria-checked={!!loc.reportToken} disabled={busy === loc.id} onClick={() => void toggle(loc)}
                  className={cx("inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border px-4 text-[13.5px] font-semibold", loc.reportToken ? "border-primary bg-primary text-on-primary" : "border-control hover:bg-selected")}>
                  {loc.reportToken ? <><Icon name="check" size={16} />QR aktiv</> : "QR einschalten"}
                </button>
              </li>
            ))}
          </ul>
        </Section>
      </div>
      {active.length > 0 && <Labels places={active.map((p) => p.loc)} all={data} orgName={org.name} />}
    </>
  );
}

function order(ls: Location[]): { loc: Location; depth: number }[] {
  const live = ls.filter((l) => !l.archivedAt && l.type !== "site");
  const kids = (id: string | null) => live.filter((l) => l.parentId === id || (id === null && ls.find((p) => p.id === l.parentId)?.type === "site")).sort((a, b) => a.code.localeCompare(b.code, "de"));
  const out: { loc: Location; depth: number }[] = [];
  const walk = (l: Location, d: number) => { out.push({ loc: l, depth: d }); for (const k of live.filter((x) => x.parentId === l.id).sort((a, b) => a.code.localeCompare(b.code, "de"))) walk(k, d + 1); };
  for (const top of kids(null)) walk(top, 0);
  return out;
}

/** A4: acht Etiketten pro Seite (2 × 4), gross genug für eine Tür. Vorschau auf dem Bildschirm, gedruckt nur die Etiketten. */
function Labels({ places, all, orgName }: { places: Location[]; all: Location[]; orgName: string }) {
  const [codes, setCodes] = useState<Record<string, string>>({});
  useEffect(() => {
    let alive = true;
    Promise.all(places.map(async (p) => [p.id, await QRCode.toDataURL(reportUrl(p.reportToken!), { margin: 0, width: 360, errorCorrectionLevel: "M", color: { dark: "#0A2724", light: "#FFFFFF" } })] as const))
      .then((list) => { if (alive) setCodes(Object.fromEntries(list)); });
    return () => { alive = false; };
  }, [places]);
  const parent = (l: Location) => all.find((x) => x.id === l.parentId && x.type !== "site")?.name;
  return (
    <section aria-label="Etiketten" className="print-area mt-10">
      <h2 className="mb-4 text-[20px] font-semibold print:hidden">Vorschau</h2>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 print:grid-cols-2 print:gap-0">
        {places.map((p) => (
          <article key={p.id} className="flex h-[66mm] break-inside-avoid items-center gap-5 rounded-lg border border-line bg-white p-5 text-[#0A2724] print:h-[70mm] print:rounded-none print:border-dashed">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {codes[p.id] ? <img src={codes[p.id]} alt="" width={150} height={150} className="h-[38mm] w-[38mm] shrink-0" /> : <span className="h-[38mm] w-[38mm] shrink-0 bg-[#F1F2EC]" />}
            <div className="min-w-0">
              <p className="text-[12.5px] font-semibold uppercase tracking-[0.08em]">Etwas kaputt?</p>
              <p className="mt-1 font-display text-[24px] leading-[1.05] tracking-[-0.02em]">Hier scannen und melden</p>
              <p className="mt-3 text-[13.5px]"><span className="rounded-sm bg-[#0A2724] px-1.5 py-0.5 font-mono text-[12px] text-[#D9F26B]">{p.code}</span> {p.name}{parent(p) ? ` · ${parent(p)}` : ""}</p>
              <p className="mt-2 text-[11px] text-[#4A5A55]">{orgName} · Ohne App, ohne Konto. Bei Gefahr: Hauswart anrufen.</p>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
