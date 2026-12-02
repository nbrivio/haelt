"use client";
import { can, dueState, fmtNumber, type ControlPlan } from "@a-real/domain";
import Link from "next/link";
import { useApp, useData } from "@/lib/app";
import { fmtDateTime, locationPath } from "@/lib/format";
import { ControlRow } from "@/components/controls";
import { Empty, Icon, LinkButton, listCls, Loading, PageHeader, Section } from "@/components/ui";

/** Kontrollen und Rundgänge: was fällig ist zuerst, dann die Woche, dann später. Darunter die letzten Durchgänge. */
export default function ControlsPage() {
  const { me, members } = useApp();
  const data = useData(async (r) => ({ plans: await r.controlPlans(), runs: await r.controlRuns(), locations: await r.locations() }));
  if (!data) return <Loading />;
  const canRun = can(me.role, "control.run");
  const canPlan = can(me.role, "control.plan");
  const group = (f: (p: ControlPlan) => boolean) => data.plans.filter(f);
  const now = group((p) => ["overdue", "today"].includes(dueState(p.nextDueAt)));
  const soon = group((p) => dueState(p.nextDueAt) === "soon");
  const later = group((p) => dueState(p.nextDueAt) === "later");
  const list = (plans: ControlPlan[]) => (
    <ul className={listCls}>{plans.map((p) => <ControlRow key={p.id} plan={p} locations={data.locations} canRun={canRun} />)}</ul>
  );
  return (
    <>
      <PageHeader title="Kontrollen">
        {canPlan && <LinkButton href="/kontrollen/neu" variant="primary"><Icon name="plus" size={20} />Kontrolle anlegen</LinkButton>}
      </PageHeader>
      {data.plans.length === 0 ? (
        <Empty title="Noch keine Kontrollen" shape="06-route" action={canPlan && <LinkButton href="/kontrollen/neu" variant="primary">Erste Kontrolle anlegen</LinkButton>}>
          Spielplatz, Fluchtwege, Feuerlöscher. Ein Mangel wird zum Auftrag.
        </Empty>
      ) : (
        <>
          {now.length > 0 && <Section title="Fällig" aside={`${now.length}`}>{list(now)}</Section>}
          {soon.length > 0 && <Section title="Diese Woche" aside={`${soon.length}`}>{list(soon)}</Section>}
          {later.length > 0 && <Section title="Später" aside={`${later.length}`}>{list(later)}</Section>}
        </>
      )}
      <WinterProof data={data} />
      {data.runs.length > 0 && (
        <Section title="Zuletzt durchgeführt">
          <ul className={listCls}>
            {data.runs.slice(0, 8).map((r) => {
              const plan = data.plans.find((p) => p.id === r.planId);
              const defects = r.results.filter((x) => x.result === "defect").length;
              return (
                <li key={r.id} className="flex items-center gap-3 px-3 py-3">
                  <Icon name={defects ? "alert" : "check"} size={20} className={defects ? "text-warning" : "text-success"} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{plan?.name ?? "Kontrolle"}</span>
                    <span className="block text-[13.5px] text-muted">{fmtDateTime(r.finishedAt)} · {members.find((m) => m.id === r.actorId)?.displayName} · {locationPath(r.locationId, data.locations)}</span>
                  </span>
                  <span className="shrink-0 text-[13.5px]">{defects ? `${defects} ${defects === 1 ? "Mangel" : "Mängel"}` : "ohne Mangel"}</span>
                </li>
              );
            })}
          </ul>
        </Section>
      )}
    </>
  );
}

/**
 * Winterdienst-Nachweis: wann, wer, was. Bei einem Sturz auf dem Areal ist das die erste Frage (Werkeigentümerhaftung).
 * Steht nur, wenn es einen Winterdienst gibt.
 */
function WinterProof({ data }: { data: { plans: ControlPlan[]; runs: import("@a-real/domain").ControlRun[]; locations: import("@a-real/domain").Location[] } }) {
  const { members } = useApp();
  const winter = data.plans.filter((p) => p.kind === "winter");
  if (!winter.length) return null;
  const runs = data.runs.filter((r) => winter.some((p) => p.id === r.planId)).slice(0, 10);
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
                  <span className="block text-[13.5px] text-muted">{members.find((m) => m.id === r.actorId)?.displayName} · {locationPath(r.locationId, data.locations)}</span>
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
