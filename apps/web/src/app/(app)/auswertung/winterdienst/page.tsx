"use client";
import { fmtNumber } from "@a-real/domain";
import { BerichtKopf } from "@/components/section-tabs";
import { KopfInhalt } from "@/components/stage-kopf";
import { useApp, useData } from "@/lib/app";
import { fmtDateTime, locationCode, locationPath } from "@/lib/format";
import { BackLink, Empty, Icon, Loading } from "@/components/ui";

/**
 * Winterdienst-Nachweis für die Saison (1. Oktober bis 30. April): jeder Einsatz mit Zeit, Person, Ort und jedem Prüfpunkt.
 * Bei einem Sturz auf dem Areal fragt die Versicherung genau danach. Druckbar, als PDF zu sichern.
 */
export default function WinterPage() {
  const { org, members } = useApp();
  const data = useData(async (r) => ({ plans: await r.controlPlans(), runs: await r.controlRuns(), locations: await r.locations() }));
  if (!data) return <Loading />;
  const now = new Date();
  const startYear = now.getMonth() >= 9 ? now.getFullYear() : now.getFullYear() - 1;
  const from = new Date(startYear, 9, 1).toISOString();
  const winter = data.plans.filter((p) => p.kind === "winter");
  const runs = data.runs.filter((r) => winter.some((p) => p.id === r.planId) && r.finishedAt >= from).sort((a, b) => a.finishedAt.localeCompare(b.finishedAt));
  if (!winter.length) return <Empty title="Kein Winterdienst eingerichtet" action={<BackLink href="/wiederkehrend/neu">Winterdienst als wiederkehrende Arbeit erfassen</BackLink>} />;
  return (
    <>
      <div className="print:hidden">
        <BerichtKopf current="winterdienst" title="Winterdienst" eyebrow={`Saison ${startYear}/${String(startYear + 1).slice(2)}`}
          actions={<button type="button" onClick={() => window.print()} className="inline-flex min-h-12 items-center gap-2 rounded-full bg-lime px-5 text-body font-semibold text-on-lime hover:bg-lime-hover md:border md:border-stage-line md:bg-transparent md:text-lime md:hover:bg-stage-2"><Icon name="export" size={20} />Drucken oder PDF</button>} />
      </div>
      <KopfInhalt>
      <article className="print-area mx-auto max-w-[210mm] bg-white px-[16mm] py-[14mm] text-print-ink border border-line print:max-w-none print:border-0 print:p-0">
        <header className="flex items-start justify-between border-b-2 border-print-ink pb-5">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em]">Winterdienst-Nachweis</p>
            <h1 className="mt-2 font-display text-[30px] font-normal leading-none tracking-[-0.03em]">Saison {startYear}/{String(startYear + 1).slice(2)}</h1>
            <p className="mt-2 text-[12.5px]">{org.name} · {runs.length} {runs.length === 1 ? "Einsatz" : "Einsätze"}</p>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/logos/wordmark-ground.svg" alt="a—real" width={84} height={24} className="mt-1" />
        </header>
        {runs.length === 0 ? <p className="mt-6 text-[12.5px]">Noch kein Einsatz in dieser Saison festgehalten.</p> : runs.map((r) => {
          const plan = winter.find((p) => p.id === r.planId)!;
          return (
            <section key={r.id} className="mt-5 break-inside-avoid border-b border-print-ink/20 pb-4">
              <p className="flex flex-wrap items-baseline gap-x-4 text-[12.5px]"><span className="tnum text-[15px] font-semibold">{fmtDateTime(r.finishedAt)}</span><span>{members.find((m) => m.id === r.actorId)?.displayName ?? "–"}</span><span>{locationCode(r.locationId, data.locations)} {locationPath(r.locationId, data.locations)}</span></p>
              <ul className="mt-2 grid gap-0.5 text-[12px]">
                {plan.items.map((it) => {
                  const x = r.results.find((y) => y.itemId === it.id);
                  const val = it.type === "number" ? (x?.value !== null && x?.value !== undefined ? `${fmtNumber(x.value)} ${it.unit ?? ""}` : "–") : x?.result === "ok" ? "erledigt" : x?.result === "defect" ? `offen: ${x.note ?? ""}` : "trifft nicht zu";
                  return <li key={it.id} className="flex gap-3"><span className="min-w-0 flex-1">{it.text}</span><span className={x?.result === "defect" ? "font-semibold" : ""}>{val}</span></li>;
                })}
              </ul>
            </section>
          );
        })}
        <footer className="mt-8 border-t border-print-ink/20 pt-3 text-[10px]">Zeitpunkt: Abschluss der Kontrolle auf dem Gerät der ausführenden Person.</footer>
      </article>
      </KopfInhalt>
    </>
  );
}
