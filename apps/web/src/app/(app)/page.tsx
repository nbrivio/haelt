"use client";
import Link from "next/link";
import { Suspense, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { DEMO_WEATHER_POINT, demoSchematic, demoSchematicBounds, weatherAlerts } from "@a-real/data";
import { can, isAbsent } from "@a-real/domain";
import { fmtDate } from "@/lib/format";
import { useApp, useData } from "@/lib/app";
import { arealElements } from "@/lib/areal";
import { useSplit } from "@/lib/media";
import { useWeather } from "@/lib/weather";
import { buildTour, Hint, nextInTour, Stage, TourList, tourOrder, type TourItem } from "@/components/home/today";
import { Punktplan } from "@/components/punktplan";
import { IssueCard } from "@/components/issues";
import { OrderDetail } from "@/components/order-detail";
import { Empty, Icon, LinkButton, Loading } from "@/components/ui";

/**
 * Heute ist die Hauptseite (ADR 0014): der Tag als Rundgang nach Gebäude. Ab Tablet links der Rundgang,
 * rechts der gewählte Eintrag mit Lageplan und Aktion; auf dem Handy «Jetzt» und darunter der Rundgang.
 */
function Heute() {
  const { org, me, members } = useApp();
  const params = useSearchParams();
  const split = useSplit();
  const data = useData(async (r) => {
    const [locations, orders, issues, assets, plans, contacts, stock, absences] = await Promise.all([r.locations(), r.orders(), r.issues(), r.assets(), r.controlPlans(), r.contacts(), r.stockItems(), r.absences()]);
    return { locations, orders, issues, assets, plans, contacts, stock, absences };
  });
  const sites = useMemo(() => (data?.locations ?? []).filter((l) => l.type === "site" && !l.archivedAt), [data]);
  const site = sites.find((s) => s.geoSource === "gwr") ?? sites[0];
  const { weather } = useWeather(site?.point ?? (org.isDemo ? DEMO_WEATHER_POINT : null));
  const alerts = useMemo(() => (weather ? weatherAlerts(weather) : []), [weather]);
  const tour = useMemo(() => (data ? buildTour({ ...data, members }, me) : null), [data, members, me]);
  const elements = useMemo(() => (data && site ? arealElements(site.id, data.locations, data.orders, data.assets) : []), [data, site]);

  if (!data || !tour) return <div className="p-4 md:p-8"><Loading /></div>;
  if (!site) {
    return (
      <div className="p-4 md:p-8"><Empty title="Noch kein Areal" shape="01-footprint" action={can(me.role, "site.configure") && <LinkButton href="/areal/einrichten" variant="primary">Areal einrichten</LinkButton>}>
        Adresse eingeben, Gebäude wählen, benennen.
      </Empty></div>
    );
  }
  const all = { ...data, members };
  const now = new Date();
  const date = new Intl.DateTimeFormat("de-CH", { weekday: "long", day: "numeric", month: "long" }).format(now);
  // Hinweis: höchstens einer sichtbar; Gefahr und (vor 10 Uhr) Glätte/Schnee von heute zuerst.
  const early = (a: (typeof alerts)[number]) => a.dayIndex === 0 && (a.kind === "snow" || a.kind === "frost") && now.getHours() < 10;
  const hints = [...alerts].sort((a, b) => Number(early(b)) - Number(early(a)) || Number(b.severity === "danger") - Number(a.severity === "danger") || a.dayIndex - b.dayIndex);
  const everything = [...tour.items, ...tour.team];
  // Gewählter Eintrag; ist er erledigt und damit aus dem Rundgang, rückt der nächste im selben Gebäude nach.
  const wanted = params.get("w");
  const gone = wanted?.startsWith("o-") ? data.orders.find((o) => `o-${o.id}` === wanted) : undefined;
  const picked = everything.find((i) => i.key === wanted) ?? (gone ? nextInTour(tour, gone.locationId, data.locations) : undefined) ?? tour.now;
  const ordersHref = can(me.role, "order.viewAll") ? "/auftraege?f=team" : "/auftraege";
  const real = !!site.point && elements.some((e) => e.location.point);
  const topOf = (locationId: string) => {
    for (let l = data.locations.find((x) => x.id === locationId); l; l = data.locations.find((x) => x.id === l!.parentId)) if (elements.some((e) => e.id === l.id)) return l.id;
    return null;
  };

  const order = tourOrder(tour);
  const posOf = (it: TourItem) => Math.max(1, order.findIndex((x) => x.key === it.key) + 1);
  const total = Math.max(1, order.length);
  const plan = (it: TourItem) => (
    <Link href={`/areal?ort=${it.locationId}`} aria-label="Im Areal zeigen" className="block">
      <Punktplan marks elements={elements} shapes={real ? undefined : demoSchematic} bounds={real ? undefined : demoSchematicBounds} selectedId={topOf(it.locationId)} />
    </Link>
  );
  const counts = (
    <p className="tnum text-[13.5px] text-muted">
      <Link href={ordersHref} className="underline-offset-4 hover:text-ink hover:underline">{tour.open} offen</Link>
      {tour.overdue > 0 && <> · <Link href={ordersHref} className="underline-offset-4 hover:text-ink hover:underline">{tour.overdue} überfällig</Link></>}
      {tour.inbox > 0 && <> · <Link href="/auftraege?f=eingang" className="underline-offset-4 hover:text-ink hover:underline">{tour.inbox} gemeldet</Link></>}
    </p>
  );
  // Vertretung: wer heute für wen arbeitet, bis wann. Eine ruhige Zeile über dem Tag.
  const covering = data.absences.filter((a) => isAbsent(a, now) && a.deputyId === me.id);
  const away = data.absences.find((a) => isAbsent(a, now) && a.memberId === me.id);
  const cover = covering.length || away ? (
    <p className="mt-2 flex items-center gap-2 text-[13.5px] text-stage-muted"><Icon name="users" size={16} />
      {away ? `Du bist abwesend gemeldet bis ${fmtDate(away.endsAt)}. Deine Aufträge hat ${members.find((m) => m.id === away.deputyId)?.displayName ?? "die Vertretung"}.`
        : `Du vertrittst ${covering.map((a) => members.find((m) => m.id === a.memberId)?.displayName).join(" und ")} bis ${fmtDate(covering[0]!.endsAt)}.`}
    </p>
  ) : null;
  const hint = hints[0] ? <Hint alert={hints[0]} more={hints.slice(1)} data={all} /> : null;
  const calm = (
    <div className="py-10">
      <p className="font-display text-[38px] font-normal leading-none tracking-[-0.035em]">Nichts offen</p>
      {tour.upcoming && <p className="mt-4 text-[14.5px] text-stage-muted">Nächste Kontrolle: {tour.upcoming.name}, {new Date(tour.upcoming.nextDueAt).toLocaleDateString("de-CH", { weekday: "long", day: "numeric", month: "long" })}</p>}
    </div>
  );
  const allOrders = <Link href={ordersHref} className="mt-2 inline-flex min-h-12 items-center gap-2 px-3 text-[14.5px] font-semibold">Alle Aufträge<Icon name="arrow-right" size={20} /></Link>;

  if (!split) {
    const now = tour.now;
    return (
      <>
        <section className="bg-stage px-5 pb-8 pt-2 text-stage-text">
          <p className="text-[13.5px] capitalize text-stage-dim">{date}</p>
          {cover}
          {hint}
          {now ? (
            <>
              <div className="-mr-2 ml-auto max-w-[340px]">{plan(now)}</div>
              <Stage item={now} nr={1} total={total} data={all} />
            </>
          ) : calm}
        </section>
        <section className="px-2 pb-28 pt-6">
          <div className="mb-2 flex items-baseline justify-between gap-3 px-3">
            <h2 className="font-display text-[20px] font-medium tracking-[-0.02em]">Danach</h2>
            {counts}
          </div>
          {(tour.items.length > 1 || tour.team.length > 0) && <TourList tour={tour} hrefFor={(it) => it.href} skipKey={now?.key} />}
          {allOrders}
        </section>
      </>
    );
  }

  return (
    <div className="grid min-h-[calc(100dvh-64px)] grid-cols-[minmax(0,1fr)_340px] lg:grid-cols-[minmax(0,1fr)_400px]">
      <section aria-label="Gewählter Eintrag" className="min-w-0 bg-stage px-8 pb-12 pt-4 text-stage-text lg:px-12">
        <p className="text-[13.5px] capitalize text-stage-dim">{date}</p>
        {cover}
        {hint}
        {picked ? (
          <>
            <div className="mt-6"><Stage key={picked.key} item={picked} nr={posOf(picked)} total={total} data={all} detailBelow plan={plan(picked)} /></div>
            {/* Ohne weiteren Schritt, Objekt oder Verlauf bleibt das Feld weg. */}
            {picked.kind === "order" && <div className="mt-10 rounded-lg bg-canvas p-5 text-ink [&:not(:has(>:not(:empty)))]:hidden lg:p-8"><OrderDetail key={picked.id} id={picked.id} embedded hideLocation bare /></div>}
            {picked.kind === "issue" && picked.issue && <ul className="mt-10 rounded-lg bg-canvas p-5 text-ink lg:p-8"><IssueCard key={picked.id} issue={picked.issue} locations={data.locations} triage={can(me.role, "issue.triage")} open /></ul>}
          </>
        ) : calm}
      </section>
      <aside className="min-w-0 bg-canvas px-4 py-8 lg:px-6">
        <div className="mb-4 flex items-baseline justify-between gap-3 px-3">
          <h2 className="font-display text-[25px] font-medium tracking-[-0.02em]">Heute</h2>
          {counts}
        </div>
        {(tour.items.length > 0 || tour.team.length > 0) && <TourList tour={tour} hrefFor={(it) => `/?w=${it.key}`} currentKey={picked?.key} />}
        {allOrders}
      </aside>
    </div>
  );
}

export default function HomePage() {
  return <Suspense fallback={<div className="p-4 md:p-8"><Loading /></div>}><Heute /></Suspense>;
}
