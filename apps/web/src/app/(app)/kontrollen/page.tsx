"use client";
import { can, dueState, type ControlPlan } from "@a-real/domain";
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
                    <span className="block text-[14px] text-muted">{fmtDateTime(r.finishedAt)} · {members.find((m) => m.id === r.actorId)?.displayName} · {locationPath(r.locationId, data.locations)}</span>
                  </span>
                  <span className="shrink-0 text-[14px]">{defects ? `${defects} ${defects === 1 ? "Mangel" : "Mängel"}` : "ohne Mangel"}</span>
                </li>
              );
            })}
          </ul>
        </Section>
      )}
    </>
  );
}
