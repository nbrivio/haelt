"use client";
import Link from "next/link";
import { Suspense, useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { can, DUTY_GROUPS, dutyCoverage, fmtNumber, minutesLabel, occurrences, scheduleLabel, type ControlPlan, type ControlRun, type Location, type Member } from "@a-real/domain";
import { useApp, useData } from "@/lib/app";
import { fmtDate, fmtDateTime, fmtWhen, locationCode, locationPath } from "@/lib/format";
import { kindIcon, planHref } from "@/components/controls";
import { cx, Empty, Icon, LateDot, LinkButton, listCls, Loading, Section, Segmented } from "@/components/ui";
import { Action } from "@/components/action";
import { KopfInhalt, StageKopf } from "@/components/stage-kopf";

type View = "liste" | "jahr" | "pflichten";
const MONTH = ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"];

/**
 * Wiederkehrende Arbeit (ADR 0026): eine Liste für alles, was sich wiederholt, mit und ohne Checkliste.
 * Der Jahresplan zeigt, wann was ansteht und wie viel Einsatz jeder Monat braucht.
 */
function Recurring() {
  const { me, members } = useApp();
  const router = useRouter();
  const v = useSearchParams().get("v");
  const view: View = v === "jahr" ? "jahr" : v === "pflichten" ? "pflichten" : "liste";
  const data = useData(async (r) => ({ plans: await r.allControlPlans(), runs: await r.controlRuns(), locations: await r.locations() }));
  if (!data) return <Loading />;
  const canPlan = can(me.role, "control.plan");
  const now = new Date();
  const active = data.plans.filter((p) => p.active).sort((a, b) => a.nextDueAt.localeCompare(b.nextDueAt));
  const paused = active.filter((p) => p.pausedUntil && new Date(p.pausedUntil) > now);
  const running = active.filter((p) => !paused.includes(p));
  const ended = data.plans.filter((p) => !p.active);
  const setView = (to: View) => router.replace(to === "liste" ? "/wiederkehrend" : `/wiederkehrend?v=${to}`);

  return (
    <>
      <StageKopf title="Wiederkehrend" eyebrow={<Link href="/offen" className="inline-flex items-center gap-1 hover:text-stage-text"><Icon name="arrow-left" size={16} />Aufgaben</Link>}
        actions={canPlan && <Action icon="plus" tone="lime" label="Wiederkehrende Arbeit erfassen" href="/wiederkehrend/neu" />}
        tabs={<Segmented tone="stage" label="Ansicht wiederkehrend" value={view} onChange={setView} options={[["liste", "Liste"], ["jahr", "Jahresplan"], ["pflichten", "Pflichten"]]} />}
        meta={<>{running.length} laufend{paused.length > 0 ? ` · ${paused.length} ausgesetzt` : ""}</>} />
      <KopfInhalt>

      {data.plans.length === 0 && view !== "pflichten" ? (
        <Empty title="Noch nichts Wiederkehrendes" shape="06-route" action={canPlan && <LinkButton href="/wiederkehrend/neu" variant="primary">Erste Arbeit erfassen</LinkButton>}>
          Rasen mähen, Abfall bereitstellen, Spielplatz kontrollieren. Einmal erfassen, a—real zeigt es, wenn es ansteht.
        </Empty>
      ) : view === "pflichten" ? (
        <div className="ar-page"><Duties plans={data.plans} locations={data.locations} canPlan={canPlan} /></div>
      ) : view === "jahr" ? (
        <div className="ar-page"><YearPlan plans={running.concat(paused)} locations={data.locations} /></div>
      ) : (
        <div className="ar-page">
          <Section title="Laufend" aside={`${running.length}`}>
            <PlanList plans={running} locations={data.locations} members={members} />
          </Section>
          {paused.length > 0 && <Section title="Ausgesetzt" aside={`${paused.length}`}><PlanList plans={paused} locations={data.locations} members={members} /></Section>}
          <WinterProof plans={data.plans} runs={data.runs} locations={data.locations} />
          {data.runs.length > 0 && (
            <Section title="Zuletzt erledigt">
              <ul className={listCls}>
                {data.runs.slice(0, 8).map((r) => {
                  const plan = data.plans.find((p) => p.id === r.planId);
                  const defects = r.results.filter((x) => x.result === "defect").length;
                  const open = r.results.filter((x) => x.result === "open").length;
                  return (
                    <li key={r.id}>
                      <Link href={plan ? planHref(plan) : "#"} className="flex items-center gap-3 px-3 py-3 hover:bg-selected">
                        <Icon name={defects ? "alert" : "check"} size={20} className={defects ? "text-warning" : "text-success"} />
                        <span className="min-w-0 flex-1">
                          <span className="block font-semibold">{plan?.name ?? "Arbeit"}</span>
                          <span className="block text-[13.5px] text-muted">{fmtDateTime(r.finishedAt)} · {members.find((m) => m.id === r.actorId)?.displayName}{r.minutes ? ` · ${minutesLabel(r.minutes)}` : ""}{r.note ? ` · ${r.note}` : ""}</span>
                        </span>
                        <span className="shrink-0 text-[13.5px] text-muted">{defects ? `${defects} ${defects === 1 ? "Mangel" : "Mängel"}` : open ? `${open} offen` : r.results.length ? "ohne Mangel" : "erledigt"}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </Section>
          )}
          {ended.length > 0 && (
            <details className="mb-8">
              <summary className="cursor-pointer px-1 text-[14.5px] font-semibold text-muted">Beendet ({ended.length})</summary>
              <div className="mt-3"><PlanList plans={ended} locations={data.locations} members={members} /></div>
            </details>
          )}
        </div>
      )}
      </KopfInhalt>
    </>
  );
}

function PlanList({ plans, locations, members }: { plans: ControlPlan[]; locations: Location[]; members: Member[] }) {
  const now = new Date();
  return (
    <ul className={listCls}>
      {plans.map((p) => {
        const late = p.active && new Date(p.nextDueAt) < now;
        const paused = p.pausedUntil && new Date(p.pausedUntil) > now;
        const when = !p.active ? "beendet" : paused ? `bis ${fmtDate(p.pausedUntil!)}` : late ? `fällig seit ${fmtWhen(p.nextDueAt)}` : `nächstes Mal ${fmtWhen(p.nextDueAt)}`;
        // Titel zuerst und ganz (Audit 1.18, Nr. 3); fällig mit Fliederpunkt, nie rot (ADR 0016)
        const whenEl = <>{late && !paused && <LateDot />}{when}</>;
        return (
          <li key={p.id}>
            <Link href={planHref(p)} className="group flex items-center gap-3 px-3 py-3.5 transition-colors duration-[120ms] hover:bg-selected">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-surface-2 text-muted"><Icon name={p.items.length ? kindIcon[p.kind] : "repeat"} size={20} /></span>
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 block text-[16px] font-semibold leading-snug">{p.name}</span>
                <span className={cx("mt-0.5 flex items-center gap-1.5 text-[13.5px] sm:hidden", late && !paused ? "font-semibold text-ink" : "text-muted")}>{whenEl}</span>
                <span className="mt-0.5 block truncate text-[13.5px] text-muted">
                  <span className="font-mono text-[12.5px]">{locationCode(p.locationId, locations)}</span> · {scheduleLabel(p.schedule, p.intervalDays)}
                  {p.estimateMinutes ? ` · ≈ ${minutesLabel(p.estimateMinutes)}` : ""} · {p.ownerId ? members.find((m) => m.id === p.ownerId)?.displayName ?? "–" : "Team"}
                  {p.items.length ? ` · ${p.items.length} Punkte` : ""}
                </span>
              </span>
              <span className={cx("tnum hidden shrink-0 items-center gap-1.5 text-right text-[13.5px] sm:flex", late && !paused ? "font-semibold text-ink" : "text-muted")}>{whenEl}</span>
              <Icon name="chevron-right" size={16} className="shrink-0 text-muted transition-transform duration-[120ms] group-hover:translate-x-0.5" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Pflichten (ADR 0038): typische Kontrollen einer Schulanlage, je mit Grundlage, und ob sie hier eingerichtet sind.
 * Ein Tipp richtet eine fehlende ein; das Formular kommt vorgefüllt und bleibt änderbar.
 */
function Duties({ plans, locations, canPlan }: { plans: ControlPlan[]; locations: Location[]; canPlan: boolean }) {
  const cov = dutyCoverage(plans);
  const done = cov.filter((c) => c.plans.length > 0).length;
  return (
    <>
      <p className="mb-6 max-w-2xl text-[14.5px] text-muted">
        <span className="font-semibold text-ink"><span className="tnum">{done}</span> von <span className="tnum">{cov.length}</span> eingerichtet.</span>{" "}
        Vorschläge für eine Schulanlage. Rhythmus und Punkte passt ihr an; massgebend bleiben Norm, Hersteller und die zuständige Fachstelle.
      </p>
      {DUTY_GROUPS.map((g) => (
        <Section key={g} title={g} aside={`${cov.filter((c) => c.template.duty.group === g && c.plans.length).length} / ${cov.filter((c) => c.template.duty.group === g).length}`}>
          <ul className={listCls}>
            {cov.filter((c) => c.template.duty.group === g).map(({ template: t, plans: ps }, i) => {
              const on = ps.length > 0;
              return (
                <li key={t.key} className="ar-in flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-4" style={{ animationDelay: `${i * 30}ms` }}>
                  <span className={cx("grid h-10 w-10 shrink-0 place-items-center rounded-full", on ? "bg-primary text-on-primary" : "bg-surface-2 text-muted")}><Icon name={on ? "check" : kindIcon[t.kind]} size={20} /></span>
                  <span className="min-w-0 flex-1 basis-64">
                    <span className="block text-[16px] font-semibold leading-snug">{t.name}</span>
                    <span className="mt-0.5 block text-[13.5px] text-muted">{t.duty.why}</span>
                    <span className="mt-1 block text-[12.5px] text-muted">
                      <span className="font-semibold text-ink">{t.duty.by === "firm" ? "Fachfirma" : "Selbst"}</span> · {scheduleLabel(t.schedule ? { ...t.schedule, monthDay: null, seasonFrom: null, seasonTo: null, workdays: null } : null, t.intervalDays)} · {t.duty.basis}
                    </span>
                  </span>
                  {on ? (
                    <span className="flex shrink-0 flex-col items-end gap-0.5 text-right text-[13.5px]">
                      {ps.slice(0, 2).map((p) => (
                        <Link key={p.id} href={planHref(p)} className="font-semibold underline underline-offset-4">
                          <span className="font-mono text-[12.5px] font-normal text-muted">{locationCode(p.locationId, locations)}</span> nächstes Mal {fmtWhen(p.nextDueAt)}
                        </Link>
                      ))}
                      {ps.length > 2 && <span className="text-muted">und {ps.length - 2} weitere</span>}
                    </span>
                  ) : canPlan ? (
                    <LinkButton href={`/wiederkehrend/neu?vorlage=${t.key}`} variant="secondary" className="min-h-11 shrink-0 text-[13.5px]"><Icon name="plus" size={20} />Einrichten</LinkButton>
                  ) : <span className="shrink-0 text-[13.5px] text-muted">fehlt</span>}
                </li>
              );
            })}
          </ul>
        </Section>
      ))}
    </>
  );
}

/** Zwölf Monate ab jetzt: Termine pro Arbeit und Monat, darunter der geschätzte Einsatz pro Monat. */
function YearPlan({ plans, locations }: { plans: ControlPlan[]; locations: Location[] }) {
  const { months, rows, totals, max } = useMemo(() => {
    const start = new Date(); start.setDate(1); start.setHours(0, 0, 0, 0);
    const months = Array.from({ length: 12 }, (_, i) => new Date(start.getFullYear(), start.getMonth() + i, 1));
    const end = new Date(start.getFullYear(), start.getMonth() + 12, 1);
    const rows = plans.map((p) => {
      const dates = occurrences(p, start, end);
      const counts = months.map((m) => dates.filter((d) => d.getFullYear() === m.getFullYear() && d.getMonth() === m.getMonth()).length);
      return { p, counts, minutes: dates.length * (p.estimateMinutes ?? 0) };
    });
    const totals = months.map((_, i) => rows.reduce((s, r) => s + r.counts[i]! * (r.p.estimateMinutes ?? 0), 0));
    return { months, rows, totals, max: Math.max(1, ...totals) };
  }, [plans]);
  const hours = (m: number) => (m ? fmtNumber(Math.round(m / 6) / 10) : "–");
  const missing = rows.filter((r) => !r.p.estimateMinutes).length;
  return (
    <section>
      <div className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
        <table className="w-full min-w-[760px] border-collapse text-[13.5px]">
          <thead>
            <tr className="border-b border-line text-muted">
              <th scope="col" className="sticky left-0 bg-canvas py-2 pr-3 text-left font-medium">Arbeit</th>
              {months.map((m) => <th key={m.toISOString()} scope="col" className="w-11 py-2 text-center font-medium">{MONTH[m.getMonth()]}{m.getMonth() === 0 ? <span className="block text-[11px] font-normal">{m.getFullYear()}</span> : null}</th>)}
              <th scope="col" className="w-16 py-2 pl-2 text-right font-medium">Std.</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ p, counts, minutes }) => (
              <tr key={p.id} className="border-b border-line">
                <th scope="row" className="sticky left-0 max-w-56 bg-canvas py-2 pr-3 text-left font-normal">
                  <Link href={planHref(p)} className="block truncate font-semibold hover:underline">{p.name}</Link>
                  <span className="block truncate text-[12.5px] text-muted"><span className="font-mono">{locationCode(p.locationId, locations)}</span> · {scheduleLabel(p.schedule, p.intervalDays)}</span>
                </th>
                {counts.map((c, i) => (
                  <td key={i} className="py-2 text-center">
                    {c > 1 ? <span className="ar-dot tnum inline-grid h-7 min-w-7 place-items-center rounded-md bg-selected px-1 text-[12.5px] font-semibold" style={{ animationDelay: `${120 + i * 28}ms` }}>{c}</span>
                      : c === 1 ? <span className="ar-dot inline-block h-2.5 w-2.5 rounded-full bg-primary" style={{ animationDelay: `${120 + i * 28}ms` }} aria-label="einmal" /> : <span className="text-line" aria-hidden>·</span>}
                  </td>
                ))}
                <td className="tnum py-2 pl-2 text-right">{hours(minutes)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" className="sticky left-0 bg-canvas pt-4 pr-3 text-left align-bottom font-semibold">Einsatz pro Monat<span className="block text-[12.5px] font-normal text-muted">Stunden, geschätzt</span></th>
              {totals.map((t, i) => (
                <td key={i} className="px-1 pt-4 align-bottom">
                  <span className="mx-auto flex h-20 w-6 items-end"><span className="ar-grow-y block w-full rounded-t-sm bg-primary/80" style={{ height: `${(t / max) * 100}%`, animationDelay: `${200 + i * 40}ms` }} /></span>
                  <span className="tnum mt-1 block text-center text-[12.5px]">{hours(t)}</span>
                </td>
              ))}
              <td className="tnum pt-4 pl-2 text-right align-bottom font-semibold">{hours(totals.reduce((a, b) => a + b, 0))}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="mt-4 text-[13.5px] text-muted"><span className="mr-1 inline-block h-2 w-2 rounded-full bg-primary align-middle" aria-hidden />einmal im Monat, Zahl: so oft. {missing > 0 ? `${missing} ${missing === 1 ? "Arbeit hat" : "Arbeiten haben"} noch keinen Aufwand und ${missing === 1 ? "fehlt" : "fehlen"} in den Stunden.` : ""}</p>
      <div className="mt-4"><LinkButton href="/export" variant="quiet"><Icon name="export" size={20} />Als Excel oder PDF</LinkButton></div>
    </section>
  );
}

/**
 * Winterdienst-Nachweis: wann, wer, was. Bei einem Sturz auf dem Areal ist das die erste Frage (Werkeigentümerhaftung).
 * Steht nur, wenn es einen Winterdienst gibt.
 */
function WinterProof({ plans, runs: all, locations }: { plans: ControlPlan[]; runs: ControlRun[]; locations: Location[] }) {
  const { members } = useApp();
  const winter = plans.filter((p) => p.kind === "winter");
  if (!winter.length) return null;
  const runs = all.filter((r) => winter.some((p) => p.id === r.planId)).slice(0, 6);
  return (
    <Section title="Winterdienst" aside={<Link href="/auswertung/winterdienst" className="font-semibold text-ink underline underline-offset-4">Nachweis</Link>}>
      {runs.length === 0 ? <p className="px-3 text-[14.5px] text-muted">Noch kein Einsatz festgehalten. Jeder abgeschlossene Winterdienst steht hier mit Zeit und Person.</p> : (
        <ul className={listCls}>
          {runs.map((r) => {
            const plan = winter.find((p) => p.id === r.planId)!;
            const salt = r.results.find((x) => plan.items.find((i) => i.id === x.itemId)?.type === "number" && x.value !== null && x.value !== undefined);
            const unit = plan.items.find((i) => i.id === salt?.itemId)?.unit;
            const open = r.results.filter((x) => x.result === "defect").length;
            return (
              <li key={r.id} className="flex items-center gap-3 px-3 py-3">
                <Icon name={open ? "alert" : "check"} size={20} className={open ? "text-danger" : "text-success"} />
                <span className="min-w-0 flex-1">
                  <span className="tnum block font-semibold">{fmtDateTime(r.finishedAt)}</span>
                  <span className="block text-[13.5px] text-muted">{members.find((m) => m.id === r.actorId)?.displayName} · {locationPath(r.locationId, locations)}</span>
                </span>
                <span className="tnum shrink-0 text-[13.5px]">{open ? `${open} offen` : "geräumt und gestreut"}{salt?.value !== undefined && salt.value !== null ? ` · ${fmtNumber(salt.value)} ${unit ?? ""}` : ""}</span>
              </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
}

export default function RecurringPage() {
  return <Suspense fallback={<Loading />}><Recurring /></Suspense>;
}
