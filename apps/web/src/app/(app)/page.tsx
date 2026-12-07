"use client";
import Link from "next/link";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useMedia, useSplit } from "@/lib/media";
import { DEMO_WEATHER_POINT, skyLabel, sunPosition, weatherAlerts } from "@a-real/data";
import { can } from "@a-real/domain";
import { useApp, useData } from "@/lib/app";
import { arealElements, arealPlan, withOpenCounts } from "@/lib/areal";
import { useWeather } from "@/lib/weather";
import { buildOpen, GROUPS, type OpenEntry } from "@/lib/open";
import { Insights } from "@/components/home/insights";
import { buildInsights } from "@/lib/insights";
import { Buehne, type StageSky } from "@/components/home/buehne";
import { SkyGlyph, Wetter } from "@/components/home/wetter";
import { Absprunge } from "@/components/home/absprunge";
import { EventsPeek } from "@/components/anlaesse";
import { DoneToast, OpenRow, UndoToast, useDeleteEntry, useQuickDone } from "@/components/open-list";
import { cx, Empty, Icon, LinkButton, Loading } from "@/components/ui";
import { Roll, useFlip } from "@/components/motion";
import { Sheet } from "@/components/sheet";

/**
 * «Start» (ADR 0028): das Areal als Bühne mit dem Wetter von jetzt, darunter was für mich offen ist,
 * das Wetter der nächsten Tage und die eigenen Absprünge. Die ganze Liste bleibt unter «Offen».
 */
function Start() {
  const { org, me, members } = useApp();
  const data = useData(async (r) => {
    const [locations, orders, issues, assets, plans, contacts, stock, runs, events] = await Promise.all([r.locations(), r.orders(), r.issues(), r.assets(), r.controlPlans(), r.contacts(), r.stockItems(), r.controlRuns(), r.events()]);
    return { locations, orders, issues, assets, plans, contacts, stock, runs, events };
  });
  const sites = useMemo(() => (data?.locations ?? []).filter((l) => l.type === "site" && !l.archivedAt), [data]);
  const site = sites.find((s) => s.geoSource === "gwr") ?? sites[0];
  const point = site?.point ?? (org.isDemo ? DEMO_WEATHER_POINT : null);
  const { weather, error } = useWeather(point);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = window.setInterval(() => setNow(new Date()), 5 * 60 * 1000); return () => window.clearInterval(t); }, []);
  const sun = useMemo(() => (point ? sunPosition(point, now) : null), [point, now]);
  const sky: StageSky | null = useMemo(() => weather ? { sky: weather.now.sky, temp: weather.now.temp, isDay: weather.now.isDay, windKmh: weather.now.windKmh, snowDepthCm: weather.now.snowDepthCm, cloud: weather.now.cloud } : null, [weather]);
  const entries = useMemo(() => (data ? buildOpen({ ...data, members }, me) : []), [data, members, me]);
  const elements = useMemo(() => {
    if (!data || !site) return [];
    return withOpenCounts(arealElements(site.id, data.locations, data.orders, data.assets), entries);
  }, [data, site, entries]);
  const staged = useMemo(() => arealPlan(elements), [elements]);
  const [selected, setSelected] = useState<string | null>(null);
  const [forecast, setForecast] = useState(false);
  const quick = useQuickDone(data);
  const wipe = useDeleteEntry(data);
  const split = useSplit();
  const phone = !useMedia("(min-width: 640px)");
  const router = useRouter();
  const flip = useFlip<HTMLUListElement>();

  if (!data) return <div className="p-4 md:p-8"><Loading /></div>;
  if (!site) {
    return <div className="p-4 md:p-8"><Empty title="Noch kein Areal" shape="01-footprint" action={can(me.role, "site.configure") && <LinkButton href="/areal/einrichten" variant="primary">Areal einrichten</LinkButton>}>Adresse eingeben, Gebäude wählen, benennen.</Empty></div>;
  }

  const date = new Intl.DateTimeFormat("de-CH", { weekday: "long", day: "numeric", month: "long" }).format(now);
  const alerts = weather ? weatherAlerts(weather) : [];
  const lead = can(me.role, "issue.triage");
  const insights = buildInsights({ entries, alerts, events: data.events, locations: data.locations, now, lead });
  const byRank = (a: OpenEntry, b: OpenEntry) => GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group) || a.sort - b.sort;
  // Für mich: was mir gehört, was niemandem gehört und heute fällig ist, Sofortiges; Leitung zusätzlich neue Meldungen
  const forMe = entries.filter((e) => e.key !== quick.done?.key && e.key !== wipe.hidden && (e.mine || e.free || e.group === "now" || (lead && e.kind === "issue")) && ["now", "new", "overdue", "today"].includes(e.group))
    .sort((a, b) => GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group) || Number(b.mine) - Number(a.mine) || a.sort - b.sort);
  const total = entries.filter((e) => e.kind !== "issue").length;
  // Was heute geschafft ist: macht den Tag sichtbar (eigene Aufträge und Durchgänge)
  const today = now.toDateString();
  const doneToday = data.orders.filter((o) => o.status === "completed" && o.ownerId === me.id && new Date(o.updatedAt).toDateString() === today).length
    + data.runs.filter((r) => r.actorId === me.id && new Date(r.finishedAt).toDateString() === today).length;
  const sel = elements.find((e) => e.id === selected);
  const selEntries = sel ? entries.filter((e) => e.topId === sel.id).sort(byRank) : [];

  const stageEl = (
      <>
        <div className={cx("mx-auto max-w-6xl md:px-6 lg:px-8", !phone && insights.length > 0 && "lg:grid lg:grid-cols-[20.5rem_minmax(0,1fr)] lg:items-center lg:gap-4")}>
          {/* Ab Desktop: die Tafel links, das Areal rechts, beides auf derselben Fläche (ADR 0040) */}
          {!phone && insights.length > 0 && <Insights className="mt-5 lg:mt-0" items={insights} orders={data.orders} plans={data.plans} locations={data.locations} />}
          <div className="min-w-0">
          {staged ? (
            <Buehne plan={staged.plan} schematic={staged.schematic} elements={elements} selectedId={selected} onSelect={setSelected} sky={sky} sun={sun}
              className={phone ? "h-[260px]" : "mt-2 h-[440px] lg:h-[500px]"} />
          ) : (
            <div className="mx-5 my-6 rounded-lg border border-dashed border-stage-line p-6 text-[14.5px] text-stage-muted md:mx-0">
              Die Gebäude sind noch nicht verortet. {can(me.role, "site.configure") && <Link href="/areal/verwalten" className="font-semibold text-lime underline underline-offset-4">Areal verwalten</Link>}
            </div>
          )}
          </div>
        </div>
        <div className="mx-auto max-w-6xl px-4 pb-5 md:px-6 lg:px-8">
          {sel ? (
            <div key={sel.id} className="ar-in border-t border-stage-line pt-3">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <span className="rounded-sm bg-lime px-1.5 py-0.5 font-mono text-[12px] text-[#0A2724]">{sel.code}</span>
                <h2 className="text-[18px] font-semibold tracking-[-0.01em]">{sel.name}</h2>
                <span className="tnum text-[13.5px] text-stage-muted">{sel.status.open ? `${sel.status.open} offen${sel.status.overdue ? ` · ${sel.status.overdue} überfällig` : ""}` : "nichts offen"}</span>
                <span className="ml-auto flex gap-1">
                  <Link href={`/offen?ort=${sel.id}`} className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-lime px-4 text-[13.5px] font-semibold text-[#0A2724] hover:bg-lime-hover">In Aufgaben<Icon name="arrow-right" size={16} /></Link>
                  <Link href={`/areal?ort=${sel.id}`} className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-stage-line px-4 text-[13.5px] font-semibold hover:bg-stage-2">Im Areal</Link>
                  <button type="button" onClick={() => setSelected(null)} aria-label="Auswahl aufheben" className="grid h-11 w-11 place-items-center rounded-full text-stage-muted hover:bg-stage-2 hover:text-stage-text"><Icon name="close" size={20} /></button>
                </span>
              </div>
              {selEntries.length > 0 && (
                <ul className="mt-2 grid gap-x-8 md:grid-cols-2">
                  {selEntries.slice(0, 4).map((e) => (
                    <li key={e.key}>
                      <Link href={e.href} className="flex min-h-11 items-center gap-3 border-b border-stage-line text-[14.5px] hover:text-lime">
                        <span className={cx("tnum w-20 shrink-0 text-[12.5px]", e.late ? "text-late" : "text-stage-dim")}>{e.danger && <span className="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-hazard align-middle" />}{e.when ?? "–"}</span>
                        <span className="min-w-0 flex-1 truncate">{e.title}</span>
                        <span className="hidden truncate font-mono text-[12px] text-stage-dim sm:block">{e.place && e.place !== sel.name ? e.place : e.code}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : null}
        </div>
      </>
  );
  const forMeEl = (
        <section aria-labelledby="fuer-dich-h" className="min-w-0">
          <div className="flex items-baseline justify-between gap-3 px-1">
            <h2 id="fuer-dich-h" className="text-[13.5px] font-semibold uppercase tracking-[0.08em] text-muted">Für dich offen</h2>
            <Link href="/offen" className="inline-flex min-h-11 shrink-0 items-center gap-1 whitespace-nowrap text-[13.5px] font-semibold hover:underline">Alle Aufgaben · <Roll value={total} className="tnum" /><Icon name="chevron-right" size={16} /></Link>
          </div>
          {forMe.length ? (
            <ul ref={flip} className="relative mt-1 border-t border-line">
              {forMe.slice(0, 6).map((e, i) => <OpenRow key={e.key} e={e} i={i} busy={quick.busy === e.key} failed={quick.failed === e.key} leaving={quick.leaving === e.key} onDone={() => void quick.quickDone(e)}
                onPick={split ? () => router.push(`/offen?sel=${e.key}`) : undefined} onDelete={wipe.deletable(e) ? () => wipe.del(e) : undefined} />)}
            </ul>
          ) : (
            <div className="mt-1 border-t border-line"><Empty art="kaffee" title="Für heute nichts Dringendes">Was später ansteht, steht unter «Aufgaben».</Empty></div>
          )}
          {(forMe.length > 6 || doneToday > 0) && (
            <p className="mt-2 flex min-h-11 flex-wrap items-center gap-x-4 px-1 text-[13.5px] text-muted">
              {doneToday > 0 && <Link href="/offen?ansicht=erledigt" className="ar-pop inline-flex items-center gap-1.5 font-semibold text-ink hover:underline"><Icon name="check" size={16} className="text-success" />Heute <Roll value={doneToday} className="tnum" /> erledigt</Link>}
              {forMe.length > 6 && <span>und {forMe.length - 6} weitere unter «Aufgaben»</span>}
            </p>
          )}
        </section>
  );

  return (
    <>
      <section className="bg-stage text-stage-text">
        <div className="mx-auto max-w-6xl px-4 pt-4 md:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
            <div className="min-w-0">
              <p className="text-[13.5px] capitalize text-stage-dim">{date}</p>
              <h1 className="mt-2 truncate pb-[0.12em] font-display text-[34px] font-normal leading-[1.08] tracking-[-0.03em] md:text-[44px]">{site.name}</h1>
            </div>
            {weather && (
              /* Wetter steht einmal auf Start (Audit 1.18, Nr. 8): jetzt im Kopf, die Prognose auf Tipp */
              <button type="button" onClick={() => setForecast(true)} aria-haspopup="dialog" className="ar-in group -mx-2 flex items-center gap-3 rounded-md px-2 pb-0.5 text-left transition-colors duration-120 hover:bg-stage-2"
                aria-label={`Jetzt ${Math.round(weather.now.temp)} Grad, ${skyLabel[weather.now.sky]}. Prognose zeigen`}>
                <SkyGlyph sky={weather.now.sky} night={!weather.now.isDay} size={34} className="text-lime" live />
                <span className="tnum font-display text-[38px] leading-none tracking-[-0.03em]"><Roll value={Math.round(weather.now.temp)} />°</span>
                <span className="text-[13.5px] leading-tight text-stage-muted">{skyLabel[weather.now.sky]}<br />Wind {Math.round(weather.now.windKmh)} km/h</span>
                <Icon name="chevron-right" size={16} className="text-stage-dim transition-transform duration-120 group-hover:translate-x-0.5" />
              </button>
            )}
          </div>
          {(phone || insights.length === 0) && <Insights className="mt-4" limit={3} items={insights} orders={data.orders} plans={data.plans} locations={data.locations} />}
        </div>
        {!phone && stageEl}
        {phone && <div className="pb-2" />}
      </section>

      {/* Handy: zuerst die eigene Arbeit, das Areal darunter (Kundentest: 3D unterwegs nur Kulisse) */}
      {phone && <div className="px-4 pb-6 pt-6">{forMeEl}</div>}
      {phone && <section className="bg-stage text-stage-text">{stageEl}</section>}

      <div className="mx-auto grid max-w-6xl gap-10 px-4 pb-28 pt-8 md:px-6 lg:px-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-14">
        {!phone && forMeEl}
        <div className="grid min-w-0 content-start gap-10">
          <EventsPeek events={data.events} locations={data.locations} canAdd={can(me.role, "event.manage")} />
        </div>
        <div className="lg:col-span-2"><Absprunge site={site} /></div>
      </div>
      {forecast && weather && <Sheet title="Wetter" onClose={() => setForecast(false)}><div className="p-2"><Wetter weather={weather} error={error} now={now} bare /></div></Sheet>}
      {wipe.pending || wipe.failed ? <UndoToast pending={wipe.pending} failed={wipe.failed} onUndo={wipe.undo} /> : <DoneToast done={quick.done} onUndo={quick.undo} />}
    </>
  );
}

export default function StartPage() {
  return <Suspense fallback={<div className="p-4 md:p-8"><Loading /></div>}><Start /></Suspense>;
}
