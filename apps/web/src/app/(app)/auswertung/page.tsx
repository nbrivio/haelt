"use client";
import Link from "next/link";
import { BerichtKopf } from "@/components/section-tabs";
import { KopfInhalt } from "@/components/stage-kopf";
import { Suspense, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { can, fmtNumber, issueKindLabel, type IssueKind, type TrendMonth } from "@a-real/domain";
import { useApp } from "@/lib/app";
import { fmtDateTime } from "@/lib/format";
import { shiftMonth, thisMonth, useDashboard, validMonth } from "@/components/report";
import { Anteile, CountUp, GrowBar, MiniUse, Takt, TrendBars, Verlauf } from "@/components/charts";
import { cx, Empty, Icon, listCls, Loading, Section } from "@/components/ui";
import { Action } from "@/components/action";

/**
 * Auswertung für die Leitung (ADR 0023): ein Monat auf einer Seite. Jede Zahl führt zur Liste dahinter.
 * Keine Zahlen pro Person. Der Monatsrapport ist dieselbe Rechnung als Dokument für Schulleitung oder Gemeinde.
 * Seit 1.8 (ADR 0034) mit Zeichnungen: Vergleich mit den Monaten davor, Verlauf Tag für Tag, Takt der wiederkehrenden Arbeit.
 */
const KIND_CLS: Record<IssueKind, string> = { defect: "bg-primary", dirty: "bg-success", missing: "bg-control", hazard: "bg-danger" };

function Auswertung() {
  const { me, members } = useApp();
  const month = validMonth(useSearchParams().get("m"));
  const data = useDashboard(month);
  if (!can(me.role, "report.view")) return <Empty title="Die Auswertung sieht die Leitung" />;
  if (!data) return <Loading />;
  const { report: r, trend } = data;
  const labels = trend.map((t) => t.label);
  const series = (pick: (t: TrendMonth) => number) => trend.map(pick);
  const short = labels.at(-1) ?? "";
  const quiet = r.orders.created + r.orders.completed + r.orders.openAtEnd === 0;
  const next = shiftMonth(month, 1);
  const future = next > thisMonth();
  return (
    <>
      {/* Monat wählen steht unter dem Titel, wo die Zahlen stehen (Audit 1.18, P3) */}
      <BerichtKopf current="monat" title="Bericht"
        actions={<Action icon="export" tone="stage" label="Monatsrapport als Dokument" href={`/auswertung/rapport?m=${month}`} />}
        meta={<span className="inline-flex items-center gap-1 rounded-full border border-stage-line p-0.5">
          <Link href={`/auswertung?m=${shiftMonth(month, -1)}`} className="grid h-10 w-10 place-items-center rounded-full text-stage-text hover:bg-stage-2" aria-label="Monat davor"><Icon name="arrow-left" size={16} /></Link>
          <span key={r.label} className="ar-page min-w-40 text-center text-[14.5px] font-semibold text-stage-text">{r.label}{r.current ? " · bis heute" : ""}</span>
          {!future ? <Link href={`/auswertung?m=${next}`} className="grid h-10 w-10 place-items-center rounded-full text-stage-text hover:bg-stage-2" aria-label="Monat danach"><Icon name="arrow-right" size={16} /></Link>
            : <span className="grid h-10 w-10 place-items-center text-stage-line" aria-hidden><Icon name="arrow-right" size={16} /></span>}
        </span>} />
      <KopfInhalt>

      <dl className="mb-10 grid grid-cols-2 border-t border-line md:grid-cols-4">
        <Figure trend={series((t) => t.completed)} labels={labels} k={data.month} href="/offen?ansicht=erledigt" n={r.orders.completed} label="Aufträge erledigt" sub={r.orders.avgDays !== null ? `im Schnitt nach ${fmtNumber(r.orders.avgDays)} Tagen` : `${r.orders.created} neu im Monat`} />
        <Figure trend={series((t) => t.open)} labels={labels} k={data.month} href="/offen" n={r.orders.openAtEnd} label={r.current ? "offen" : "am Monatsende offen"} sub={r.orders.overdueAtEnd ? `davon ${r.orders.overdueAtEnd} überfällig` : "nichts überfällig"} late={r.orders.overdueAtEnd > 0} />
        <Figure trend={series((t) => t.runs)} labels={labels} k={data.month} href="/wiederkehrend" n={r.controls.runs} label="Durchgänge wiederkehrender Arbeit" sub={[r.controls.planned ? `${r.controls.done} von ${r.controls.planned} geplant` : null, r.controls.withDefects ? `${r.controls.withDefects} mit Mängeln` : "ohne Mängel"].filter(Boolean).join(" · ")} />
        <Figure trend={series((t) => t.issues)} labels={labels} k={data.month} href="/offen" n={r.issues.total} label="Meldungen" sub={[r.issues.hazards ? `${r.issues.hazards} Gefahr` : null, r.issues.external ? `${r.issues.external} von aussen` : null].filter(Boolean).join(" · ") || "keine Gefahr"} alert={r.issues.hazards > 0} />
      </dl>

      <Section title="Verlauf">
        <Verlauf key={data.month} days={r.days} before={data.before} beforeLabel={labels.at(-2)} monthShort={short}
          summary={quiet ? "Noch kein Auftrag in diesem Monat." : `${r.current ? "Bis heute" : r.label}: ${r.orders.created} neu · ${r.orders.completed} erledigt · ${r.orders.openAtEnd} offen`} />
      </Section>

      <div key={data.month} className="grid gap-x-10 lg:grid-cols-2">
        <Section title="Meldungen nach Gebäude">
          {r.issues.byBuilding.length === 0 ? <p className="px-3 text-muted">Keine Meldungen in diesem Monat.</p> : (
            <>
            <Anteile parts={r.issues.byKind.map((x) => ({ key: x.kind, label: issueKindLabel[x.kind], count: x.count, cls: KIND_CLS[x.kind] }))} />
            <ul className={listCls}>{r.issues.byBuilding.map((b, i) => (
              <li key={b.id} className="flex items-center gap-3 px-3 py-3"><span className="w-14 font-mono text-[12.5px] text-muted">{b.code}</span><span className="min-w-0 flex-1 font-medium">{b.name}</span>
                <GrowBar n={b.count} max={r.issues.byBuilding[0]!.count} i={i} className="hidden w-28 sm:block" /><span className="tnum w-8 text-right font-semibold">{b.count}</span></li>
            ))}</ul>
            </>
          )}
        </Section>
        <Section title="Wiederkehrende Arbeit" aside={r.controls.minutesPlanned > 0 ? <span className="tnum text-[13.5px] text-muted" title="Ist: erfasste Minuten, sonst die Schätzung. Soll: fällige Durchgänge mal Schätzung.">Einsatz <span className="font-semibold text-ink">{hours(r.controls.minutesDone)}</span> von {hours(r.controls.minutesPlanned)} geplant</span> : undefined}>
          {r.controls.byPlan.length === 0 ? <p className="px-3 text-muted">Kein Durchgang in diesem Monat.</p> : (
            <ul className={listCls}>{r.controls.byPlan.map((p) => (
              <li key={p.planId} className="px-3 py-3">
                <div className="flex items-center gap-3"><span className="min-w-0 flex-1 font-medium">{p.name}</span><span className="tnum text-[13.5px] text-muted" title={p.planned ? `${p.runs} gemacht, ${p.planned} fällig` : undefined}>{p.planned ? <><span className={cx(p.runs < p.planned ? "font-semibold text-ink" : undefined)}>{p.runs}</span> von {p.planned}</> : `${p.runs} ×`}</span>
                  <span className={cx("tnum w-24 text-right text-[13.5px]", p.defects ? "font-semibold text-danger" : "text-muted")}>{p.defects ? `${p.defects} ${p.defects === 1 ? "Mangel" : "Mängel"}` : "ohne Mangel"}</span></div>
                <div className="mt-1.5"><Takt days={r.days} marks={p.marks} label={`${p.name}: Durchgänge am ${p.marks.map((m) => `${m.day}.`).join(", ")}`} /></div>
              </li>
            ))}</ul>
          )}
        </Section>
        {r.meters.length > 0 && (
          <Section title="Zählerstände">
            <ul className={listCls}>{r.meters.map((m) => (
              <li key={`${m.planId}-${m.itemId}`} className="flex items-baseline gap-3 px-3 py-3"><span className="min-w-0 flex-1 font-medium">{m.label}</span>
                <MiniUse values={trend.map((t) => t.meters[`${m.planId}-${m.itemId}`] ?? null)} labels={labels} unit={m.unit ?? ""} />
                <span className="tnum text-[13.5px] text-muted">{m.to !== null ? `${fmtNumber(m.to)} ${m.unit ?? ""}` : "kein Wert"}</span>
                <span className="tnum w-36 text-right font-semibold">{m.use !== null ? `+ ${fmtNumber(m.use)} ${m.unit ?? ""}` : "–"}</span></li>
            ))}</ul>
            <p className="mt-2 px-3 text-[12.5px] text-muted">Verbrauch: letzter Wert im Monat minus letzter Wert davor.</p>
          </Section>
        )}
        {r.winter.runs.length > 0 && (
          <Section title="Winterdienst" aside={<Link href={`/auswertung/winterdienst?m=${month}`} className="font-semibold text-ink underline underline-offset-4">Nachweis</Link>}>
            <ul className={listCls}>{r.winter.runs.slice(-6).reverse().map((w) => (
              <li key={w.id} className="flex items-center gap-3 px-3 py-3"><span className="tnum min-w-0 flex-1 font-medium">{fmtDateTime(w.at)}</span>
                <span className="text-[13.5px] text-muted">{members.find((m) => m.id === w.actorId)?.displayName}</span>
                <span className="tnum w-24 text-right text-[13.5px]">{w.salt !== null ? `${fmtNumber(w.salt)} ${w.unit ?? ""}` : ""}</span></li>
            ))}</ul>
          </Section>
        )}
        <Section title="Ersatz nötig" aside={<Link href="/inventar?zustand=ersatz" className="font-semibold text-ink underline underline-offset-4">Inventar</Link>}>
          {r.replacementDue.length === 0 ? <p className="px-3 text-muted">Kein Gerät braucht Ersatz.</p> : (
            <ul className={listCls}>{r.replacementDue.map((a) => <li key={a.id}><Link href={`/inventar/objekt?id=${a.id}`} className="flex min-h-12 items-center gap-3 px-3 hover:bg-selected"><span className="font-mono text-[12.5px] text-muted">{a.tag}</span><span className="font-medium">{a.name}</span></Link></li>)}</ul>
          )}
        </Section>
        <Section title="Material" aside={<Link href="/lager" className="font-semibold text-ink underline underline-offset-4">Lager</Link>}>
          {r.reorder.length === 0 && r.materialUsed.length === 0 ? <p className="px-3 text-muted">Nichts entnommen, nichts nachzubestellen.</p> : (
            <ul className={listCls}>
              {r.reorder.map((i) => <li key={`r-${i.id}`} className="flex items-center gap-3 px-3 py-3"><span className="min-w-0 flex-1 font-medium">{i.name}</span><span className="text-[13.5px] font-semibold text-danger">Nachbestellen · {fmtNumber(i.quantity)} {i.unit}</span></li>)}
              {r.materialUsed.map((i) => <li key={`u-${i.id}`} className="flex items-center gap-3 px-3 py-3"><span className="min-w-0 flex-1 font-medium">{i.name}</span><span className="tnum text-[13.5px] text-muted">{fmtNumber(i.amount)} {i.unit} entnommen</span></li>)}
            </ul>
          )}
        </Section>
      </div>
      </KopfInhalt>
    </>
  );
}

/** Stunden, auf halbe gerundet: «41,5 h». */
const hours = (min: number) => `${fmtNumber(Math.round(min / 30) / 2)} h`;

function Figure({ n, label, sub, href, alert, late, trend, labels, k }: { n: number; label: string; sub: ReactNode; href: string; /** Gefahr: rot */ alert?: boolean; /** Überfällig: Fliederpunkt, nicht rot (ADR 0016) */ late?: boolean; trend: number[]; labels: string[]; k: string }) {
  return (
    <Link href={href} className="group border-b border-line py-5 pr-4 transition-colors duration-[120ms] odd:pr-4 hover:bg-selected md:border-r md:px-4 md:first:pl-0 md:last:border-r-0">
      <dd className="flex items-end justify-between gap-3">
        <span className="tnum font-display text-[48px] font-light leading-none tracking-[-0.03em]"><CountUp value={n} /><span className="sr-only">{n}</span></span>
        <TrendBars key={k} values={trend} labels={labels} what={label} />
      </dd>
      <dt className="mt-2 text-[14.5px] font-semibold">{label}</dt>
      <p className={cx("mt-1 flex items-center gap-1.5 text-[13.5px]", alert ? "font-semibold text-danger" : late ? "font-semibold text-ink" : "text-muted")}>{late && !alert && <span className="h-2 w-2 shrink-0 rounded-full bg-late" aria-hidden />}{sub}</p>
    </Link>
  );
}
export default function AuswertungPage() {
  return <Suspense fallback={<Loading />}><Auswertung /></Suspense>;
}
