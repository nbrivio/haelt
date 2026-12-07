"use client";
import { Suspense, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { can, fmtNumber, priorityLabel, statusLabel } from "@a-real/domain";
import { useApp, useData } from "@/lib/app";
import { fmtDate, fmtDateTime, locationCode, locationPath } from "@/lib/format";
import { useReport, validMonth } from "@/components/report";
import { BackLink, Button, Empty, Icon, Loading } from "@/components/ui";

/**
 * Monatsrapport für Schulleitung oder Gemeinde (ADR 0023): dieselben Zahlen wie die Auswertung, als A4-Dokument.
 * «Als PDF sichern» über den Druckdialog des Geräts; nichts verlässt das Gerät ungefragt.
 */
function Rapport() {
  const { me, org, members } = useApp();
  const month = validMonth(useSearchParams().get("m"));
  const r = useReport(month);
  const extra = useData(async (repo) => ({ issues: await repo.issues(), orders: await repo.orders(), locations: await repo.locations() }), [month]);
  if (!can(me.role, "report.view")) return <Empty title="Den Rapport erstellt die Leitung" />;
  if (!r || !extra) return <Loading />;
  const inMonth = (iso: string) => iso >= r.from && iso < r.to;
  const hazards = extra.issues.filter((i) => i.hazard && inMonth(i.createdAt));
  const openDefects = extra.orders.filter((o) => (o.priority === "critical" || o.priority === "high") && !["completed", "cancelled"].includes(o.status));
  const name = (id: string) => (id === "extern" ? "Von aussen" : members.find((m) => m.id === id)?.displayName ?? "–");
  return (
    <>
      <div className="print:hidden">
        <BackLink href={`/auswertung?m=${month}`}>Auswertung</BackLink>
        <div className="mb-6 flex flex-wrap items-center gap-3">
          <p className="min-w-0 flex-1 text-[14.5px] text-muted">Vorschau. «Drucken» öffnet den Druckdialog; dort «Als PDF sichern» wählen.</p>
          <Button variant="primary" onClick={() => window.print()}><Icon name="export" size={20} />Drucken oder als PDF</Button>
        </div>
      </div>
      <article className="print-area mx-auto max-w-[210mm] bg-white px-[16mm] py-[14mm] text-print-ink shadow-[0_1px_0_#0001,0_12px_40px_#0A272414] print:max-w-none print:p-0 print:shadow-none">
        <header className="flex items-start justify-between border-b-2 border-print-ink pb-5">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em]">Monatsrapport Hauswartung</p>
            <h1 className="mt-2 font-display text-[30px] font-normal leading-none tracking-[-0.03em]">{r.label}</h1>
            <p className="mt-2 text-[12.5px]">{org.name}{r.current ? ` · Stand ${fmtDate(new Date().toISOString())}` : ""}</p>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/logos/wordmark-ground.svg" alt="a—real" width={84} height={24} className="mt-1" />
        </header>

        <section className="grid grid-cols-4 border-b border-print-ink/20 py-5">
          {[[r.orders.completed, "Aufträge erledigt", r.orders.avgDays !== null ? `Ø ${fmtNumber(r.orders.avgDays)} Tage` : ""],
            [r.orders.openAtEnd, r.current ? "offen" : "offen am Monatsende", r.orders.overdueAtEnd ? `${r.orders.overdueAtEnd} überfällig` : "keine überfällig"],
            [r.controls.runs, "Kontrollen", [r.controls.planned ? `${r.controls.done} von ${r.controls.planned} geplant` : null, `${r.controls.defects} Mängel`].filter(Boolean).join(" · ")],
            [r.issues.total, "Meldungen", `${r.issues.hazards} Gefahr · ${r.issues.external} von aussen`]].map(([n, l, s]) => (
            <div key={String(l)} className="pr-3"><p className="tnum font-display text-[32px] font-light leading-none">{n}</p><p className="mt-1.5 text-[12px] font-semibold">{l}</p><p className="text-[11px]">{s}</p></div>
          ))}
        </section>

        <Block title="Gefahrenmeldungen" empty="Keine Gefahrenmeldung in diesem Monat." rows={hazards.map((i) => [fmtDateTime(i.createdAt), `${locationCode(i.locationId, extra.locations)} ${locationPath(i.locationId, extra.locations)}`, i.description, i.status === "resolved" ? "erledigt" : i.status === "dismissed" ? "geschlossen" : "offen"])} head={["Wann", "Wo", "Was", "Stand"]} />
        <Block title="Offene Mängel (hoch und kritisch)" empty="Keine offenen Mängel." rows={openDefects.map((o) => [`${locationCode(o.locationId, extra.locations)}`, o.title, priorityLabel[o.priority], statusLabel[o.status]])} head={["Ort", "Auftrag", "Priorität", "Stand"]} />
        <Block title="Kontrollen" empty="Keine Kontrolle durchgeführt." rows={r.controls.byPlan.map((p) => [p.name, p.planned ? `${p.runs} von ${p.planned}` : `${p.runs} ×`, p.defects ? `${p.defects} Mängel` : "ohne Mangel"])} head={["Kontrolle", "Gemacht (Soll)", "Ergebnis"]} />
        <Block title="Meldungen nach Gebäude" empty="Keine Meldungen." rows={r.issues.byBuilding.map((b) => [b.code, b.name, String(b.count)])} head={["Code", "Gebäude", "Meldungen"]} />
        {r.winter.runs.length > 0 && <Block title="Winterdienst" empty="" rows={r.winter.runs.map((w) => [fmtDateTime(w.at), name(w.actorId), w.open ? `${w.open} Punkt(e) offen` : "geräumt und gestreut", w.salt !== null ? `${fmtNumber(w.salt)} ${w.unit ?? ""}` : "–"])} head={["Wann", "Wer", "Ergebnis", "Streumittel"]} />}
        {r.meters.length > 0 && <Block title="Zählerstände" empty="" rows={r.meters.map((m) => [m.label, m.to !== null ? `${fmtNumber(m.to)} ${m.unit ?? ""}` : "–", m.use !== null ? `${fmtNumber(m.use)} ${m.unit ?? ""}` : "–"])} head={["Zähler", "Stand", "Verbrauch"]} />}
        <Block title="Ersatz nötig" empty="Kein Gerät braucht Ersatz." rows={r.replacementDue.map((a) => [a.tag, a.name])} head={["Inventar", "Gerät"]} />
        {(r.reorder.length > 0 || r.materialUsed.length > 0) && <Block title="Material" empty="" rows={[...r.materialUsed.map((m) => [m.name, `${fmtNumber(m.amount)} ${m.unit} entnommen`]), ...r.reorder.map((i) => [i.name, `nachbestellen (Bestand ${fmtNumber(i.quantity)} ${i.unit})`])]} head={["Material", ""]} />}

        <footer className="mt-8 flex justify-between border-t border-print-ink/20 pt-3 text-[10px]">
          <span>{org.name} · {r.label}</span><span>Erstellt {fmtDateTime(new Date().toISOString())} von {me.displayName}</span>
        </footer>
      </article>
    </>
  );
}

function Block({ title, rows, head, empty }: { title: string; rows: ReactNode[][]; head: string[]; empty: string }) {
  return (
    <section className="mt-6 break-inside-avoid">
      <h2 className="mb-2 text-[12.5px] font-semibold uppercase tracking-[0.08em]">{title}</h2>
      {rows.length === 0 ? <p className="text-[12px]">{empty}</p> : (
        <table className="w-full border-collapse text-left text-[12px]">
          <thead><tr>{head.map((h) => <th key={h} className="border-b border-print-ink py-1 pr-3 font-semibold">{h}</th>)}</tr></thead>
          <tbody>{rows.map((r, i) => <tr key={i} className="align-top">{r.map((c, j) => <td key={j} className="tnum border-b border-print-ink/10 py-1.5 pr-3">{c}</td>)}</tr>)}</tbody>
        </table>
      )}
    </section>
  );
}

export default function RapportPage() {
  return <Suspense fallback={<Loading />}><Rapport /></Suspense>;
}
