"use client";
import Link from "next/link";
import { Suspense, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { DEMO_WEATHER_POINT, demoSchematic, demoSchematicBounds, weatherAlerts } from "@a-real/data";
import { can } from "@a-real/domain";
import { useApp, useData } from "@/lib/app";
import { arealElements } from "@/lib/areal";
import { locationPath } from "@/lib/format";
import { useSplit } from "@/lib/media";
import { useWeather } from "@/lib/weather";
import { buildTour, Hint, Next, NowBlock, nextInTour, TourList, type TourItem } from "@/components/home/today";
import { Lageplan } from "@/components/lageplan";
import { IssueCard } from "@/components/issues";
import { OrderDetail } from "@/components/order-detail";
import { kindIcon } from "@/components/controls";
import { cx, Empty, Icon, LinkButton, Loading } from "@/components/ui";

/**
 * Heute ist die Hauptseite (ADR 0014): der Tag als Rundgang nach Gebäude. Ab Tablet links der Rundgang,
 * rechts der gewählte Eintrag mit Lageplan und Aktion; auf dem Handy «Jetzt» und darunter der Rundgang.
 */
function Heute() {
  const { org, me, members } = useApp();
  const params = useSearchParams();
  const split = useSplit();
  const data = useData(async (r) => {
    const [locations, orders, issues, assets, plans] = await Promise.all([r.locations(), r.orders(), r.issues(), r.assets(), r.controlPlans()]);
    return { locations, orders, issues, assets, plans };
  });
  const sites = useMemo(() => (data?.locations ?? []).filter((l) => l.type === "site" && !l.archivedAt), [data]);
  const site = sites.find((s) => s.geoSource === "gwr") ?? sites[0];
  const { weather } = useWeather(site?.point ?? (org.isDemo ? DEMO_WEATHER_POINT : null));
  const alerts = useMemo(() => (weather ? weatherAlerts(weather) : []), [weather]);
  const tour = useMemo(() => (data ? buildTour({ ...data, members }, me) : null), [data, members, me]);
  const elements = useMemo(() => (data && site ? arealElements(site.id, data.locations, data.orders, data.assets) : []), [data, site]);

  if (!data || !tour) return <Loading />;
  if (!site) {
    return (
      <Empty title="Noch kein Areal" shape="01-footprint" action={can(me.role, "site.configure") && <LinkButton href="/areal/einrichten" variant="primary">Areal einrichten</LinkButton>}>
        Gib die Adresse ein, wähle die Gebäude auf der Karte und gib ihnen eure Namen. Danach erscheint hier euer Tag.
      </Empty>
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

  const head = (
    <header className="mb-3">
      <p className="text-[13px] font-medium capitalize text-muted">{date}</p>
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h1 className="text-[26px] font-bold leading-tight tracking-[-0.03em]">Heute</h1>
        <p className="tnum text-[14px] text-muted">
          <Link href={ordersHref} className="underline-offset-4 hover:text-ink hover:underline">{tour.open} offen</Link>
          {tour.overdue > 0 && <> · <Link href={ordersHref} className="font-medium text-danger underline-offset-4 hover:underline">{tour.overdue} überfällig</Link></>}
          {tour.inbox > 0 && <> · <Link href="/auftraege?f=eingang" className="underline-offset-4 hover:text-ink hover:underline">{tour.inbox} neu gemeldet</Link></>}
        </p>
      </div>
    </header>
  );
  const hint = hints[0] && <div className="mb-3"><Hint alert={hints[0]} more={hints.slice(1)} data={all} /></div>;
  const calm = tour.items.length === 0 && (
    <div className="rounded-lg border border-line bg-surface p-5">
      <p className="text-[18px] font-semibold">Nichts offen für dich.</p>
      <p className="mt-1 text-[14px] text-muted">{tour.upcoming ? `Als Nächstes fällig: ${tour.upcoming.name}, ${new Date(tour.upcoming.nextDueAt).toLocaleDateString("de-CH", { weekday: "long", day: "numeric", month: "long" })}.` : "Neue Aufträge und Meldungen erscheinen hier."}</p>
    </div>
  );
  const list = (hrefFor: (it: TourItem) => string, currentKey?: string, skipKey?: string) => (
    <div className="overflow-hidden rounded-lg border border-line bg-surface [&>section:first-child>h2]:border-t-0">
      <TourList tour={tour} hrefFor={hrefFor} currentKey={currentKey} skipKey={skipKey} />
    </div>
  );

  if (!split) {
    return (
      <>
        {head}
        {hint}
        {tour.now && <div className="mb-4">{tour.now.order ? <Next order={tour.now.order} data={all} /> : <NowBlock item={tour.now} locations={data.locations} />}</div>}
        {calm}
        {(tour.items.length > 1 || tour.team.length > 0) && (
          <>
            <h2 className="mb-2 px-1 text-[13px] font-medium text-muted">Danach, nach Gebäude</h2>
            {list((it) => it.href, undefined, tour.now?.key)}
          </>
        )}
        <Link href={ordersHref} className="mt-3 flex min-h-12 items-center gap-2 px-1 text-[15px] font-semibold">Alle Aufträge<Icon name="arrow-right" size={20} /></Link>
      </>
    );
  }

  return (
    <div className="grid grid-cols-[300px_minmax(0,1fr)] items-start gap-5 lg:grid-cols-[380px_minmax(0,1fr)] lg:gap-8">
      <div className="min-w-0">
        {head}
        {hint}
        {calm}
        {(tour.items.length > 0 || tour.team.length > 0) && list((it) => `/?w=${it.key}`, picked?.key)}
        <Link href={ordersHref} className="mt-2 inline-flex min-h-11 items-center gap-2 px-1 text-[14px] font-semibold text-muted hover:text-ink">Alle Aufträge<Icon name="arrow-right" size={16} /></Link>
      </div>
      <section aria-label="Gewählter Eintrag" className="sticky top-20 min-w-0 md:max-h-[calc(100dvh-96px)] md:overflow-auto md:overscroll-contain md:pb-32 [scrollbar-width:thin]">
        {picked ? (
          <>
            <Link href={`/areal?ort=${picked.locationId}`} title="Im Areal öffnen" className="mb-4 flex items-center gap-4 rounded-lg border border-line bg-surface p-3 transition-colors hover:bg-selected">
              <span className="w-[168px] shrink-0"><Lageplan compact elements={elements} shapes={real ? undefined : demoSchematic} bounds={real ? undefined : demoSchematicBounds} selectedId={topOf(picked.locationId)} /></span>
              <span className="min-w-0">
                <span className="block font-mono text-[13px] text-muted">{picked.code}</span>
                <span className="block text-[16px] font-semibold leading-snug">{locationPath(picked.locationId, data.locations)}</span>
                {(() => { const a = data.locations.find((l) => l.id === picked.locationId)?.aliases; return a?.length ? <span className="block text-[13px] text-muted">auch «{a.join("», «")}»</span> : null; })()}
              </span>
              <Icon name="chevron-right" size={20} className="ml-auto shrink-0 text-muted" />
            </Link>
            {picked.kind === "order" && <OrderDetail key={picked.id} id={picked.id} embedded hideLocation />}
            {picked.kind === "issue" && picked.issue && <ul><IssueCard key={picked.id} issue={picked.issue} locations={data.locations} triage={can(me.role, "issue.triage")} open /></ul>}
            {picked.kind === "plan" && picked.plan && (
              <div className="rounded-lg border border-line bg-surface p-5">
                <p className="flex items-center gap-2 text-[13px] font-medium text-muted"><Icon name={kindIcon[picked.plan.kind]} size={16} />Kontrolle</p>
                <h2 className="mt-1 text-[26px] font-bold leading-tight tracking-[-0.03em]">{picked.plan.name}</h2>
                <p className={cx("mt-1 text-[14px]", picked.bad ? "font-medium text-danger" : "text-muted")}>{picked.meta.replace("Kontrolle · ", "")} · {picked.plan.items.length} Prüfpunkte{picked.plan.items.some((i) => i.critical) ? ", davon sicherheitsrelevant" : ""}</p>
                <LinkButton href={picked.href} variant="primary" className="mt-5 min-h-14 text-[17px] sm:min-w-64"><Icon name="checklist" />Kontrolle starten</LinkButton>
              </div>
            )}
          </>
        ) : <Empty title="Alles erledigt" shape="06-route">Wähle links einen Eintrag oder melde etwas Neues.</Empty>}
      </section>
    </div>
  );
}

export default function HomePage() {
  return <Suspense fallback={<Loading />}><Heute /></Suspense>;
}
