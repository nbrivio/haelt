"use client";
import Link from "next/link";
import { BerichtTabs } from "@/components/section-tabs";
import { Suspense, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { can } from "@a-real/domain";
import { useApp, useData } from "@/lib/app";
import { buildReport, fileName, type ExportData, type ReportKey } from "@/lib/export";
import { isoDay, rangeLabel, readFilter, writeFilter, type Period } from "@/lib/export-filter";
import { download, toCsv, toXlsx } from "@/lib/xlsx";
import { cx, Empty, Icon, inputCls, Loading, PageHeader } from "@/components/ui";

type Format = "xlsx" | "csv" | "pdf";
const REPORTS: { key: ReportKey; title: string; text: string; formats: Format[]; range: boolean }[] = [
  { key: "auftraege", title: "Aufträge", text: "Angelegt, fällig oder abgeschlossen im Zeitraum, dazu alles noch Offene. Mit Status, Person und Link.", formats: ["xlsx", "csv"], range: true },
  { key: "erledigt", title: "Erledigte Arbeiten", text: "Aufträge und wiederkehrende Arbeit mit Datum, Ort, Person, Aufwand und Fotos.", formats: ["xlsx", "pdf"], range: true },
  { key: "jahresplan", title: "Jahresplan", text: "Zwölf Monate ab Beginn des Zeitraums: Termine pro Arbeit und Stunden pro Monat.", formats: ["xlsx", "pdf"], range: false },
  { key: "kontrollen", title: "Kontrollen", text: "Jeder Durchgang mit Ergebnis pro Punkt, Notiz und Person. Nachweis für Spielplatz, Fluchtwege, Brandschutz.", formats: ["pdf", "xlsx"], range: true },
  { key: "zaehler", title: "Zählerstände", text: "Strom, Wasser, Heizung: jeder abgelesene Stand mit Datum.", formats: ["xlsx"], range: true },
  { key: "inventar", title: "Inventar", text: "Alle Objekte mit Ort, Zustand und Lebensdauer. Stand heute.", formats: ["xlsx"], range: false },
];
const PERIODS: [Period, string][] = [["month", "Dieser Monat"], ["lastMonth", "Letzter Monat"], ["year", "Dieses Jahr"], ["lastYear", "Letztes Jahr"], ["custom", "Eigener Zeitraum"]];
const FORMAT: Record<Format, string> = { xlsx: "Excel", csv: "CSV", pdf: "PDF" };
const chip = (on: boolean) => cx("inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[13.5px] font-semibold transition-colors duration-[120ms]", on ? "border-primary bg-primary text-on-primary" : "border-control bg-surface hover:bg-selected");

/**
 * Export (ADR 0027): alles, was a—real festhält, als Excel, CSV oder PDF. Im Browser erzeugt, ohne Server.
 * Ein Zeitraum und dieselben Filter für alle Listen.
 */
function Export() {
  const { org, me, members } = useApp();
  const router = useRouter();
  const q = useSearchParams();
  const qs = q.toString();
  const f = useMemo(() => readFilter(new URLSearchParams(qs)), [qs]);
  const [busy, setBusy] = useState<string | null>(null);
  const raw = useData(async (r) => {
    const [orders, events, plans, runs, locations, assets] = await Promise.all([r.orders(), r.orderEvents(), r.allControlPlans(), r.controlRuns(), r.locations(), r.assets()]);
    return { orders, events, plans, runs, locations, assets };
  });
  const data: ExportData | null = raw ? { ...raw, members } : null;
  const counts = useMemo(() => (raw ? Object.fromEntries(REPORTS.map((r) => [r.key, buildReport(r.key, { ...raw, members }, f).sheet.rows.length])) : {}), [raw, members, f]);

  if (!can(me.role, "report.view")) return <Empty title="Exporte erstellt die Leitung" />;
  if (!data) return <Loading />;
  const set = (patch: Partial<typeof f>) => router.replace(`/export?${writeFilter({ ...f, ...patch })}`);
  const tops = data.locations.filter((l) => !l.archivedAt && data.locations.find((p) => p.id === l.parentId)?.type === "site").sort((a, b) => a.code.localeCompare(b.code, "de"));
  const people = members.filter((m) => m.active);

  const save = (key: ReportKey | "alles", format: Format) => {
    if (format === "pdf") { router.push(`/export/druck?b=${key}&${writeFilter(f)}`); return; }
    setBusy(`${key}-${format}`);
    try {
      if (key === "alles") {
        const reports = REPORTS.map((r) => buildReport(r.key, data, f));
        download(toXlsx(reports.map((r) => r.sheet), { title: `${org.name}: Export ${rangeLabel(f)}`, author: org.name }), `${fileName("Export", f, org.name)}.xlsx`);
      } else {
        const r = buildReport(key, data, f);
        download(format === "csv" ? toCsv(r.sheet) : toXlsx([r.sheet], { title: `${org.name}: ${r.title}`, author: org.name }), `${fileName(r.title, f, org.name)}.${format}`);
      }
    } finally { setBusy(null); }
  };

  return (
    <div className="max-w-4xl">
      <BerichtTabs current="export" />
      <PageHeader title="Export" eyebrow="Excel, CSV, PDF">
        <button type="button" onClick={() => save("alles", "xlsx")} className="inline-flex min-h-12 items-center gap-2 rounded-full bg-primary px-5 text-[14.5px] font-semibold text-on-primary hover:bg-[#17413B]">
          <Icon name="export" size={20} />Alles in einer Excel-Datei
        </button>
      </PageHeader>

      <section aria-label="Auswahl" className="mb-8 rounded-lg bg-surface p-4 md:p-5">
        <p className="mb-2 text-[13.5px] font-medium">Zeitraum <span className="font-normal text-muted">· {rangeLabel(f)}</span></p>
        <div className="flex flex-wrap gap-1.5">
          {PERIODS.map(([p, l]) => <button key={p} type="button" aria-pressed={f.period === p} className={chip(f.period === p)} onClick={() => set({ period: p })}>{l}</button>)}
        </div>
        {f.period === "custom" && (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-[14.5px]">
            <input type="date" aria-label="Von" className={cx(inputCls, "w-auto")} value={isoDay(f.from)} onChange={(e) => e.target.value && set({ from: new Date(`${e.target.value}T00:00`) })} />
            bis
            <input type="date" aria-label="Bis" className={cx(inputCls, "w-auto")} value={isoDay(new Date(f.to.getTime() - 1))} onChange={(e) => { if (!e.target.value) return; const t = new Date(`${e.target.value}T00:00`); t.setDate(t.getDate() + 1); set({ to: t }); }} />
          </div>
        )}
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <label className="block text-[13.5px] font-medium">Ort
            <select className={cx(inputCls, "mt-1")} value={f.place ?? ""} onChange={(e) => set({ place: e.target.value || null })}>
              <option value="">Ganzes Areal</option>
              {tops.map((t) => <option key={t.id} value={t.id}>{t.code} · {t.name}</option>)}
            </select>
          </label>
          <label className="block text-[13.5px] font-medium">Person
            <select className={cx(inputCls, "mt-1")} value={f.person ?? ""} onChange={(e) => set({ person: e.target.value || null })}>
              <option value="">Alle</option>
              {people.map((m) => <option key={m.id} value={m.id}>{m.displayName}</option>)}
            </select>
          </label>
          <label className="block text-[13.5px] font-medium">Status der Aufträge
            <select className={cx(inputCls, "mt-1")} value={f.status} onChange={(e) => set({ status: e.target.value as typeof f.status })}>
              <option value="all">Alle</option><option value="open">Nur offene</option><option value="done">Nur abgeschlossene</option>
            </select>
          </label>
        </div>
      </section>

      <ul className="divide-y divide-line border-y border-line">
        {REPORTS.map((r) => (
          <li key={r.key} className="flex flex-wrap items-center gap-x-4 gap-y-3 px-1 py-4 md:px-3">
            <div className="min-w-0 flex-1 basis-72">
              <p className="text-[16px] font-semibold">{r.title} <span className="tnum ml-1 text-[13.5px] font-normal text-muted">{counts[r.key] ?? 0} {counts[r.key] === 1 ? "Zeile" : "Zeilen"}</span></p>
              <p className="mt-0.5 text-[13.5px] text-muted">{r.text}</p>
            </div>
            <div className="flex shrink-0 gap-1.5">
              {r.formats.map((fm) => (
                <button key={fm} type="button" disabled={busy !== null} onClick={() => save(r.key, fm)}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-control bg-surface px-4 text-[13.5px] font-semibold hover:border-primary hover:bg-primary hover:text-on-primary disabled:opacity-60">
                  <Icon name="export" size={16} />{FORMAT[fm]}
                </button>
              ))}
            </div>
          </li>
        ))}
        <li className="flex flex-wrap items-center gap-x-4 gap-y-3 px-1 py-4 md:px-3">
          <div className="min-w-0 flex-1 basis-72">
            <p className="text-[16px] font-semibold">Monatsrapport und Winterdienst-Nachweis</p>
            <p className="mt-0.5 text-[13.5px] text-muted">Für Schulleitung und Gemeinde, als A4-Dokument.</p>
          </div>
          <div className="flex shrink-0 gap-1.5">
            <Link href="/auswertung/rapport" className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-control bg-surface px-4 text-[13.5px] font-semibold hover:bg-selected">Rapport<Icon name="chevron-right" size={16} /></Link>
            <Link href="/auswertung/winterdienst" className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-control bg-surface px-4 text-[13.5px] font-semibold hover:bg-selected">Winterdienst<Icon name="chevron-right" size={16} /></Link>
          </div>
        </li>
      </ul>
      <p className="mt-4 text-[13.5px] text-muted">Die Dateien entstehen auf diesem Gerät aus den Daten, die hier abgeglichen sind. PDF: Druckansicht, dort «Als PDF sichern».</p>
    </div>
  );
}

export default function ExportPage() {
  return <Suspense fallback={<Loading />}><Export /></Suspense>;
}
