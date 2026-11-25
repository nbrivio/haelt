"use client";
import { Suspense, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { can } from "@a-real/domain";
import { useApp, useData } from "@/lib/app";
import { workRank } from "@/lib/next";
import { Count, Empty, Icon, LinkButton, List, Loading, PageHeader, Section, Segmented } from "@/components/ui";
import { isTerminal, OrderRow } from "@/components/order-row";
import { IssueCard, isInbox } from "@/components/issues";

type Filter = "eingang" | "meine" | "team" | "erledigt";

/**
 * Der Arbeitsort: Eingang (Meldungen, die zu Aufträgen werden), meine, Team, erledigt.
 * Meldung und daraus entstehender Auftrag liegen nebeneinander statt in zwei Bereichen.
 */
function Orders() {
  const { me, members } = useApp();
  const raw = useSearchParams().get("f");
  const data = useData(async (r) => ({ orders: await r.orders(), locations: await r.locations(), issues: await r.issues() }));
  if (!data) return <Loading />;
  const seeAll = can(me.role, "order.viewAll");
  const triage = can(me.role, "issue.triage");
  const inbox = data.issues.filter(isInbox);
  const handled = data.issues.filter((i) => !isInbox(i));
  const mineOpen = data.orders.filter((o) => !isTerminal(o) && o.ownerId === me.id);
  const teamOpen = data.orders.filter((o) => !isTerminal(o));
  const f: Filter = raw === "eingang" || raw === "team" || raw === "erledigt" ? (raw === "team" && !seeAll ? "meine" : raw) : "meine";

  const options: (readonly [Filter, ReactNode])[] = [
    ["eingang", <>Eingang<Count n={inbox.length} /></>],
    ["meine", <>Meine<Count n={mineOpen.length} /></>],
    ...(seeAll ? [["team", <>Team<Count n={teamOpen.length} /></>] as const] : []),
    ["erledigt", "Erledigt"],
  ];

  const visible = data.orders.filter((o) => seeAll || o.ownerId === me.id);
  const rows = visible
    .filter((o) => (f === "erledigt" ? isTerminal(o) : !isTerminal(o) && (f === "team" || o.ownerId === me.id)))
    .sort(f === "erledigt" ? (a, b) => b.updatedAt.localeCompare(a.updatedAt) : (a, b) => workRank(a, me.id) - workRank(b, me.id));
  const empty = { eingang: "", meine: "Dir ist kein offener Auftrag zugewiesen.", team: "Im Team ist nichts offen.", erledigt: "Noch nichts abgeschlossen." }[f];

  return (
    <>
      <PageHeader title="Aufträge">
        <LinkButton href="/kontrollen" variant="secondary"><Icon name="checklist" size={20} />Kontrollen</LinkButton>
      </PageHeader>
      <div className="-mx-4 mb-6 overflow-x-auto px-4 [scrollbar-width:none] md:mx-0 md:px-0">
        <Segmented label="Ansicht" value={f} options={options} hrefFor={(k) => `/auftraege?f=${k}`} />
      </div>

      {f === "eingang" ? (
        <>
          <Section title="Neu gemeldet" aside={inbox.length ? `${inbox.length} offen` : undefined}>
            {inbox.length === 0
              ? <Empty title="Der Eingang ist leer" shape="06-route">Neue Meldungen von Team und Lehrpersonen erscheinen hier. {triage ? "Du machst daraus Aufträge." : "Die Leitung macht daraus Aufträge."}</Empty>
              : <ul className="flex flex-col gap-3">{inbox.map((i) => <IssueCard key={i.id} issue={i} locations={data.locations} triage={triage} />)}</ul>}
          </Section>
          {handled.length > 0 && (
            <Section title="Bearbeitet" aside={`${handled.length}`}>
              <ul className="flex flex-col gap-3">{handled.map((i) => <IssueCard key={i.id} issue={i} locations={data.locations} triage={false} />)}</ul>
            </Section>
          )}
        </>
      ) : rows.length ? (
        <List label="Aufträge">{rows.map((o) => <OrderRow key={o.id} order={o} locations={data.locations} members={members} />)}</List>
      ) : (
        <Empty title={empty} shape="03-steps">{!seeAll && f === "meine" ? "Du siehst die Aufträge, die dir zugewiesen sind." : null}</Empty>
      )}
    </>
  );
}
export default function OrdersPage() {
  return <Suspense fallback={<Loading />}><Orders /></Suspense>;
}
