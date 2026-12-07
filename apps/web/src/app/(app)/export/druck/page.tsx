"use client";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { can } from "@a-real/domain";
import { useApp, useData } from "@/lib/app";
import { buildReport, type ReportKey } from "@/lib/export";
import { rangeLabel, readFilter, writeFilter } from "@/lib/export-filter";
import type { Cell, Column } from "@/lib/xlsx";
import { BackLink, Button, Empty, Icon, Loading } from "@/components/ui";

const KEYS: ReportKey[] = ["auftraege", "erledigt", "jahresplan", "kontrollen", "zaehler", "inventar"];
const pad = (n: number) => String(n).padStart(2, "0");
const show = (v: Cell, col: Column): string => {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return `${pad(v.getDate())}.${pad(v.getMonth() + 1)}.${v.getFullYear()}${col.format === "date" ? "" : ` ${pad(v.getHours())}:${pad(v.getMinutes())}`}`;
  if (typeof v === "number") return v.toLocaleString("de-CH");
  if (typeof v === "object") return "";
  return v;
};
/** In der Druckansicht ohne Link- und Fotospalten; ausgeschriebene Orte nur, wo Platz ist. */
const DROP = new Set(["Link", "Fotos"]);

/**
 * Druckansicht für PDF (ADR 0027): dieselbe Tabelle wie in Excel, als A4. Kontrollen pro Durchgang gruppiert,
 * damit jeder Nachweis für sich steht. «Als PDF sichern» über den Druckdialog.
 */
function Druck() {
  const q = useSearchParams();
  const key = KEYS.find((k) => k === q.get("b")) ?? "erledigt";
  const f = readFilter(q);
  const { org, me, members } = useApp();
  const raw = useData(async (r) => {
    const [orders, events, plans, runs, locations, assets] = await Promise.all([r.orders(), r.orderEvents(), r.allControlPlans(), r.controlRuns(), r.locations(), r.assets()]);
    return { orders, events, plans, runs, locations, assets };
  }, [q.toString()]);
  if (!can(me.role, "report.view")) return <Empty title="Exporte erstellt die Leitung" />;
  if (!raw) return <Loading />;
  const report = buildReport(key, { ...raw, members }, f);
  const keep = report.sheet.columns.map((c, i) => [c, i] as const).filter(([c, i]) => !DROP.has(c.label) && report.sheet.rows.some((r) => r[i] !== null && r[i] !== undefined && r[i] !== "") && !(key === "kontrollen" && ["Kontrolle", "Ort", "Ort ausgeschrieben", "Person", "Durchgeführt am"].includes(c.label)));
  const wide = key === "jahresplan" || key === "auftraege" || key === "erledigt" || key === "inventar";
  const place = f.place ? raw.locations.find((l) => l.id === f.place) : null;
  const person = f.person ? members.find((m) => m.id === f.person)?.displayName : null;
  const sub = [key === "jahresplan" ? `ab ${f.from.toLocaleDateString("de-CH", { month: "long", year: "numeric" })}` : key === "inventar" ? `Stand ${new Date().toLocaleDateString("de-CH")}` : rangeLabel(f), place ? `${place.code} ${place.name}` : null, person].filter(Boolean).join(" · ");

  const table = (rows: Cell[][], totals?: Cell[]) => (
    <table className="w-full border-collapse text-left text-[10.5px] leading-snug">
      <thead><tr>{keep.map(([c]) => <th key={c.label} className={`border-b border-print-ink py-1 pr-2 align-bottom font-semibold ${c.format === "number" ? "text-right" : ""}`}>{c.label}</th>)}</tr></thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i} className="break-inside-avoid border-b border-print-ink/15">
            {keep.map(([c, j]) => {
              const v = r[j];
              const bad = v === "Mangel";
              return <td key={c.label} className={`py-1 pr-2 align-top ${c.format === "number" ? "tnum text-right" : ""} ${bad ? "font-semibold text-print-danger" : ""}`}>{show(v, c)}</td>;
            })}
          </tr>
        ))}
      </tbody>
      {totals && <tfoot><tr>{keep.map(([c, j]) => <td key={c.label} className={`border-t-2 border-print-ink py-1 pr-2 font-semibold ${c.format === "number" ? "tnum text-right" : ""}`}>{show(totals[j], c)}</td>)}</tr></tfoot>}
    </table>
  );

  return (
    <>
      <style>{`@page { size: A4 ${wide ? "landscape" : "portrait"}; margin: 12mm; }`}</style>
      <div className="print:hidden">
        <BackLink href={`/export?${writeFilter(f)}`}>Export</BackLink>
        <div className="mb-6 flex flex-wrap items-center gap-3">
          <p className="min-w-0 flex-1 text-[14.5px] text-muted">Vorschau. «Drucken» öffnet den Druckdialog; dort «Als PDF sichern» wählen.</p>
          <Button variant="primary" onClick={() => window.print()}><Icon name="export" size={20} />Drucken oder als PDF</Button>
        </div>
      </div>
      <article className={`print-area mx-auto ${wide ? "max-w-[297mm]" : "max-w-[210mm]"} bg-white px-[12mm] py-[12mm] text-print-ink shadow-[0_1px_0_#0001,0_12px_40px_#0A272414] print:max-w-none print:p-0 print:shadow-none`}>
        <header className="mb-5 flex items-end justify-between gap-6 border-b-2 border-print-ink pb-4">
          <div>
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em]">{org.name}</p>
            <h1 className="mt-1.5 font-display text-[26px] font-normal leading-none tracking-[-0.03em]">{report.title}</h1>
            <p className="mt-1.5 text-[12px]">{sub}</p>
          </div>
          <p className="tnum text-right text-[11px]">{report.groups ? `${report.groups.length} ${report.groups.length === 1 ? "Durchgang" : "Durchgänge"}` : `${report.sheet.rows.length} ${report.sheet.rows.length === 1 ? "Zeile" : "Zeilen"}`}<br />erstellt {new Date().toLocaleString("de-CH", { dateStyle: "medium", timeStyle: "short" })}</p>
        </header>
        {report.sheet.rows.length === 0 ? <p className="py-10 text-[13px]">Im gewählten Zeitraum nichts festgehalten.</p>
          : key === "kontrollen" && report.groups ? report.groups.map((g, i) => (
            <section key={i} className="mb-6 break-inside-avoid">
              <h2 className="text-[13px] font-semibold">{g.title}</h2>
              <p className="mb-1.5 text-[11px]">{g.meta}</p>
              {table(g.rows)}
              <p className="mt-2 text-[10px] text-print-ink/60">Unterschrift ____________________________</p>
            </section>
          )) : table(report.sheet.rows, report.sheet.totals)}
        <footer className="mt-8 flex justify-between border-t border-print-ink/20 pt-2 text-[9.5px]">
          <span>{org.name} · {report.title}</span><span>a—real</span>
        </footer>
      </article>
    </>
  );
}

export default function DruckPage() {
  return <Suspense fallback={<Loading />}><Druck /></Suspense>;
}
