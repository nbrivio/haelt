"use client";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { can, type Issue, type Location } from "@a-real/domain";
import { useApp, useData } from "@/lib/app";
import { useSplit } from "@/lib/media";
import { workRank } from "@/lib/next";
import { fmtWhen, locationCode, locationPath } from "@/lib/format";
import { Count, cx, Empty, Icon, LinkButton, List, Loading, PageHeader, Section, Segmented } from "@/components/ui";
import { isTerminal, OrderRow } from "@/components/order-row";
import { IssueCard, isInbox } from "@/components/issues";
import { OrderDetail } from "@/components/order-detail";

type Filter = "eingang" | "meine" | "team" | "erledigt";

/**
 * Der Arbeitsort: Eingang (Meldungen, die zu Aufträgen werden), meine, Team, erledigt.
 * Handy: Liste, ein Tipp öffnet den Auftrag. Ab Tablet: Liste links, Auftrag oder Sichtung rechts (Planung).
 */
function Orders() {
  const { me, members } = useApp();
  const params = useSearchParams();
  const router = useRouter();
  const raw = params.get("f");
  const split = useSplit();
  const data = useData(async (r) => ({ orders: await r.orders(), locations: await r.locations(), issues: await r.issues() }));
  if (!data) return <Loading />;
  const seeAll = can(me.role, "order.viewAll");
  const triage = can(me.role, "issue.triage");
  const inbox = data.issues.filter(isInbox).sort((a, b) => Number(b.hazard) - Number(a.hazard));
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
  const empty = { eingang: "", meine: "Nichts zugewiesen.", team: "Im Team ist nichts offen.", erledigt: "Noch nichts abgeschlossen." }[f];

  const header = (
    <>
      <PageHeader title="Aufträge">
        <LinkButton href="/wiederkehrend" variant="secondary"><Icon name="sync" size={20} />Wiederkehrend</LinkButton>
        {triage && <LinkButton href="/auswertung" variant="secondary"><Icon name="report" size={20} />Auswertung</LinkButton>}
        {triage && <LinkButton href="/auftraege/neu" variant="primary"><Icon name="plus" size={20} />Auftrag</LinkButton>}
      </PageHeader>
      <div className="-mx-4 mb-6 overflow-x-auto px-4 [scrollbar-width:none] md:mx-0 md:mb-4 md:px-0">
        <Segmented label="Ansicht" value={f} options={options} hrefFor={(k) => `/auftraege?f=${k}`} />
      </div>
    </>
  );

  // ── Ab Tablet: zwei Spalten ───────────────────────────────────────────────
  if (split) {
    const pickedIssue = f === "eingang" ? data.issues.find((i) => i.id === params.get("m")) ?? inbox[0] : undefined;
    const pickedOrder = f !== "eingang" ? rows.find((o) => o.id === params.get("id")) ?? rows[0] : undefined;
    return (
      <>
        {header}
        <div className="grid grid-cols-[300px_minmax(0,1fr)] items-start gap-5 lg:grid-cols-[400px_minmax(0,1fr)] lg:gap-6">
          <div className="min-w-0">
            {f === "eingang" ? (
              <>
                {inbox.length === 0
                  ? <Empty title="Der Eingang ist leer" shape="06-route">Neue Meldungen von Team und Lehrpersonen erscheinen hier.</Empty>
                  : <IssueList issues={inbox} locations={data.locations} current={pickedIssue?.id} />}
                {handled.length > 0 && (
                  <>
                    <p className="mb-2 mt-6 px-1 text-[12px] font-semibold text-muted">Bearbeitet · {handled.length}</p>
                    <IssueList issues={handled} locations={data.locations} current={pickedIssue?.id} />
                  </>
                )}
              </>
            ) : rows.length ? (
              <List label="Aufträge">{rows.map((o) => <OrderRow key={o.id} order={o} locations={data.locations} members={members} compact current={o.id === pickedOrder?.id} href={`/auftraege?f=${f}&id=${o.id}`} />)}</List>
            ) : <Empty title={empty} shape="03-steps">{!seeAll && f === "meine" ? "Nur dir zugewiesene Aufträge." : null}</Empty>}
          </div>
          <section aria-label={f === "eingang" ? "Meldung sichten" : "Auftrag"} className="sticky top-20 min-w-0 md:max-h-[calc(100dvh-96px)] md:overflow-auto md:overscroll-contain md:pb-32 [scrollbar-width:thin]">
            {f === "eingang"
              ? pickedIssue
                ? (
                  <>
                    <ul><IssueCard key={pickedIssue.id} issue={pickedIssue} locations={data.locations} triage={triage && isInbox(pickedIssue)} open onDone={() => router.replace(`/auftraege?f=eingang&m=${pickedIssue.id}`, { scroll: false })} /></ul>
                    {!isInbox(pickedIssue) && inbox[0] && (
                      <LinkButton href={`/auftraege?f=eingang&m=${inbox[0].id}`} variant="primary" className="mt-3">Nächste Meldung sichten<Icon name="arrow-right" size={20} /></LinkButton>
                    )}
                  </>
                )
                : <Empty title="Nichts zu sichten" shape="06-route">{triage ? "Noch nichts gemeldet." : "Die Leitung sichtet Meldungen."}</Empty>
              : pickedOrder
                ? <div className="rounded-lg bg-surface p-4 lg:p-6"><OrderDetail key={pickedOrder.id} id={pickedOrder.id} embedded /></div>
                : <Empty title="Kein Auftrag gewählt" shape="03-steps">Wähle links einen Auftrag.</Empty>}
          </section>
        </div>
      </>
    );
  }

  // ── Handy ─────────────────────────────────────────────────────────────────
  return (
    <>
      {header}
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
        <Empty title={empty} shape="03-steps">{!seeAll && f === "meine" ? "Nur dir zugewiesene Aufträge." : null}</Empty>
      )}
    </>
  );
}

/** Kompakte Meldungen für die linke Spalte: Gefahr zuerst, Ort mit Nummer, wer und wann. */
function IssueList({ issues, locations, current }: { issues: Issue[]; locations: Location[]; current?: string }) {
  const { members } = useApp();
  return (
    <ul aria-label="Meldungen" className="divide-y divide-line border-y border-line">
      {issues.map((i) => (
        <li key={i.id} className={cx(i.id === current && "bg-selected shadow-[inset_4px_0_0_var(--ar-ui-primary)]")}>
          <Link href={`/auftraege?f=eingang&m=${i.id}`} scroll={false} aria-current={i.id === current || undefined} className="flex min-h-16 items-start gap-3 px-4 py-3 hover:bg-selected">
            {i.hazard && isInbox(i) ? <Icon name="alert" size={20} className="mt-0.5 text-danger" label="Gefahr" /> : <Icon name="message" size={20} className="mt-0.5 text-muted" />}
            <span className="min-w-0 flex-1">
              <span className="line-clamp-2 font-semibold leading-snug">{i.description}</span>
              <span className="block truncate text-[12.5px] text-muted"><span className="font-mono">{locationCode(i.locationId, locations)}</span> · {locationPath(i.locationId, locations)}</span>
              <span className="block truncate text-[12.5px] text-muted">{members.find((m) => m.id === i.reporterId)?.displayName ?? "Unbekannt"} · {fmtWhen(i.createdAt)}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default function OrdersPage() {
  return <Suspense fallback={<Loading />}><Orders /></Suspense>;
}
