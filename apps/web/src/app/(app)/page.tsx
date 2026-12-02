"use client";
import Link from "next/link";
import { Suspense, useEffect, useMemo, useState } from "react";
import { DEMO_WEATHER_POINT, demoSchematic, demoSchematicBounds, weatherAlerts } from "@a-real/data";
import { can, isAbsent, type OrderAction, type WorkOrder } from "@a-real/domain";
import { fmtDate } from "@/lib/format";
import { useApp, useData } from "@/lib/app";
import { arealElements } from "@/lib/areal";
import { useWeather } from "@/lib/weather";
import { buildOpen, GROUPS, groupLabel, type OpenEntry, type OpenGroup } from "@/lib/open";
import { Hint } from "@/components/home/today";
import { Punktplan } from "@/components/punktplan";
import { cx, Empty, Icon, LinkButton, Loading } from "@/components/ui";

type Who = "all" | "mine";
type View = "list" | "plan";
const PREF = "a-real.offen";
const readPref = (): { who?: Who; view?: View } => { try { return JSON.parse(localStorage.getItem(PREF) ?? "{}"); } catch { return {}; } };

/**
 * «Offen» ist die Hauptseite (ADR 0025, ersetzt den Rundgang aus ADR 0014): alles, was ansteht, in einer Liste,
 * nach Zeit gruppiert. Der Hauswart wählt Reihenfolge und Weg; «Erledigt» in einem Tipp, wo kein Nachweis nötig ist.
 */
function Offen() {
  const { org, me, members, repo, refresh } = useApp();
  const data = useData(async (r) => {
    const [locations, orders, issues, assets, plans, contacts, stock, absences] = await Promise.all([r.locations(), r.orders(), r.issues(), r.assets(), r.controlPlans(), r.contacts(), r.stockItems(), r.absences()]);
    return { locations, orders, issues, assets, plans, contacts, stock, absences };
  });
  const [who, setWho] = useState<Who>("all");
  const [view, setView] = useState<View>("list");
  const [place, setPlace] = useState<string | null>(null);
  const [danger, setDanger] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [done, setDone] = useState<{ key: string; title: string; href: string } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { const p = readPref(); if (p.who) setWho(p.who); if (p.view) setView(p.view); }, []);
  useEffect(() => { try { localStorage.setItem(PREF, JSON.stringify({ who, view })); } catch { /* privat */ } }, [who, view]);
  useEffect(() => { if (!done) return; const t = window.setTimeout(() => setDone(null), 5000); return () => window.clearTimeout(t); }, [done]);

  const sites = useMemo(() => (data?.locations ?? []).filter((l) => l.type === "site" && !l.archivedAt), [data]);
  const site = sites.find((s) => s.geoSource === "gwr") ?? sites[0];
  const { weather } = useWeather(site?.point ?? (org.isDemo ? DEMO_WEATHER_POINT : null));
  const alerts = useMemo(() => (weather ? weatherAlerts(weather) : []), [weather]);
  const entries = useMemo(() => (data ? buildOpen({ ...data, members }, me) : []), [data, members, me]);
  const elements = useMemo(() => (data && site ? arealElements(site.id, data.locations, data.orders, data.assets) : []), [data, site]);

  if (!data) return <div className="p-4 md:p-8"><Loading /></div>;
  if (!site) {
    return <div className="p-4 md:p-8"><Empty title="Noch kein Areal" shape="01-footprint" action={can(me.role, "site.configure") && <LinkButton href="/areal/einrichten" variant="primary">Areal einrichten</LinkButton>}>Adresse eingeben, Gebäude wählen, benennen.</Empty></div>;
  }

  const now = new Date();
  const date = new Intl.DateTimeFormat("de-CH", { weekday: "long", day: "numeric", month: "long" }).format(now);
  const early = (a: (typeof alerts)[number]) => a.dayIndex === 0 && (a.kind === "snow" || a.kind === "frost") && now.getHours() < 10;
  const hints = [...alerts].sort((a, b) => Number(early(b)) - Number(early(a)) || Number(b.severity === "danger") - Number(a.severity === "danger") || a.dayIndex - b.dayIndex);
  const covering = data.absences.filter((a) => isAbsent(a, now) && a.deputyId === me.id);
  const away = data.absences.find((a) => isAbsent(a, now) && a.memberId === me.id);
  const tops = data.locations.filter((l) => !l.archivedAt && data.locations.find((p) => p.id === l.parentId)?.type === "site").sort((a, b) => a.code.localeCompare(b.code, "de"));

  const shown = entries.filter((e) => e.key !== done?.key && (who === "all" || e.mine || e.kind === "issue") && (!place || e.topId === place) && (!danger || e.danger));
  const count = (g: OpenGroup) => entries.filter((e) => e.group === g).length;
  const overdue = count("overdue");

  const quickDone = async (e: OpenEntry) => {
    setBusy(e.key); setFailed(null);
    let ok = false;
    if (e.quick?.kind === "plan") {
      const p = data.plans.find((x) => x.id === e.id);
      ok = !!p && (await repo.completeControl(p.id, p.version, [], me)).ok;
    } else if (e.quick?.kind === "order") {
      let o: WorkOrder | undefined = data.orders.find((x) => x.id === e.id);
      for (const step of e.quick.steps) {
        if (!o) break;
        const action: OrderAction = step === "assign" ? { type: "assign", ownerId: me.id } : step === "start" ? { type: "start" } : { type: "complete" };
        const r = await repo.transition(o.id, o.version, action, [], me);
        if (!r.ok) { o = undefined; break; }
        o = r.value;
      }
      ok = !!o && o.status === "completed";
    }
    setBusy(null);
    if (!ok) { setFailed(e.key); return; }
    setDone({ key: e.key, title: e.title, href: e.href });
    refresh();
  };

  return (
    <>
      <section className="bg-stage px-5 pb-7 pt-3 text-stage-text md:px-10 md:pb-9">
        <div className="mx-auto max-w-4xl">
          <p className="text-[13.5px] capitalize text-stage-dim">{date}</p>
          <div className="mt-3 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
            <h1 className="font-display text-[42px] font-normal leading-none tracking-[-0.035em] md:text-[52px]">Offen</h1>
            <p className="tnum pb-1 text-[14.5px] text-stage-muted">
              {entries.filter((e) => e.kind !== "issue").length} anstehend
              {overdue > 0 && <> · <span className="text-stage-text">{overdue} überfällig</span></>}
              {count("new") > 0 && <> · {count("new")} neu gemeldet</>}
            </p>
          </div>
          {(covering.length > 0 || away) && (
            <p className="mt-3 flex items-center gap-2 text-[13.5px] text-stage-muted"><Icon name="users" size={16} />
              {away ? `Du bist abwesend gemeldet bis ${fmtDate(away.endsAt)}. Deine Aufträge hat ${members.find((m) => m.id === away.deputyId)?.displayName ?? "die Vertretung"}.`
                : `Du vertrittst ${covering.map((a) => members.find((m) => m.id === a.memberId)?.displayName).join(" und ")} bis ${fmtDate(covering[0]!.endsAt)}.`}
            </p>
          )}
          {hints[0] && <Hint alert={hints[0]} more={hints.slice(1)} data={{ ...data, members }} />}
        </div>
      </section>

      <div className="sticky top-16 z-20 border-b border-line bg-canvas/95 backdrop-blur print:hidden">
        <div className="mx-auto flex max-w-4xl items-center gap-2 overflow-x-auto px-4 py-2.5 md:px-10 [&::-webkit-scrollbar]:hidden">
          <Seg<Who> value={who} onChange={setWho} options={[["all", "Alle"], ["mine", "Meine"]]} label="Wessen Arbeit" />
          <span className="h-6 w-px shrink-0 bg-line" aria-hidden />
          <button type="button" aria-pressed={!place} onClick={() => setPlace(null)} className={chip(!place)}>Alle Orte</button>
          {tops.map((t) => (
            <button key={t.id} type="button" aria-pressed={place === t.id} onClick={() => setPlace(place === t.id ? null : t.id)} className={chip(place === t.id)} title={t.name}>
              <span className="font-mono text-[12.5px]">{t.code}</span>
            </button>
          ))}
          <span className="h-6 w-px shrink-0 bg-line" aria-hidden />
          <button type="button" aria-pressed={danger} onClick={() => setDanger(!danger)} className={cx(chip(danger), danger && "!border-danger !bg-danger !text-white")}><Icon name="alert" size={16} />Gefahr</button>
          <span className="ml-auto pl-2" />
          <Seg<View> value={view} onChange={setView} options={[["list", "Liste"], ["plan", "Plan"]]} label="Ansicht" />
        </div>
      </div>

      <div className="mx-auto max-w-4xl px-2 pb-28 pt-4 md:px-8">
        {view === "plan" ? (
          <PlanView elements={elements} real={!!site.point && elements.some((e) => e.location.point)} tops={tops} entries={entries}
            onPick={(id) => { setPlace(id); setView("list"); }} />
        ) : shown.length === 0 ? (
          <div className="px-3 py-14">
            <p className="font-display text-[30px] leading-tight tracking-[-0.02em]">{entries.length ? "Hier ist nichts offen" : "Nichts offen"}</p>
            <p className="mt-2 text-[14.5px] text-muted">{entries.length ? "Mit anderen Filtern siehst du mehr." : "Neue Meldungen und fällige Arbeiten erscheinen hier."}</p>
          </div>
        ) : GROUPS.map((g) => {
          const list = shown.filter((e) => e.group === g);
          if (!list.length) return null;
          return (
            <section key={g} aria-labelledby={`g-${g}`} className="mb-6">
              <h2 id={`g-${g}`} className={cx("flex items-baseline justify-between px-3 pb-1.5 text-[13.5px] font-semibold uppercase tracking-[0.08em]", g === "now" || g === "overdue" ? "text-danger" : "text-muted")}>
                {groupLabel[g]}<span className="tnum font-normal normal-case tracking-normal">{list.length}</span>
              </h2>
              <ul className="border-t border-line">
                {list.map((e) => <Row key={e.key} e={e} busy={busy === e.key} failed={failed === e.key} onDone={() => void quickDone(e)} />)}
              </ul>
            </section>
          );
        })}
        <div className="mt-2 flex flex-wrap gap-2 px-1">
          <LinkButton href="/auftraege" variant="quiet"><Icon name="work-order" size={20} />Alle Aufträge</LinkButton>
          <LinkButton href="/wiederkehrend" variant="quiet"><Icon name="sync" size={20} />Wiederkehrend</LinkButton>
        </div>
      </div>

      {done && (
        <div role="status" className="fixed inset-x-0 bottom-24 z-40 mx-auto flex w-fit max-w-[calc(100%-2rem)] items-center gap-3 rounded-full bg-stage py-2 pl-5 pr-2 text-[14.5px] text-stage-text shadow-lg md:bottom-8">
          <Icon name="check" size={20} className="text-lime" /><span className="truncate">«{done.title}» erledigt</span>
          <Link href={done.href} className="rounded-full px-3 py-2 font-semibold text-lime underline-offset-4 hover:underline">Ansehen</Link>
        </div>
      )}
    </>
  );
}

const chip = (on: boolean) => cx("inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[13.5px] font-semibold transition-colors duration-[120ms]", on ? "border-primary bg-primary text-on-primary" : "border-control bg-surface hover:bg-selected");

function Seg<T extends string>({ value, onChange, options, label }: { value: T; onChange(v: T): void; options: [T, string][]; label: string }) {
  return (
    <span role="radiogroup" aria-label={label} className="inline-flex shrink-0 rounded-full border border-control bg-surface p-0.5">
      {options.map(([v, l]) => (
        <button key={v} type="button" role="radio" aria-checked={value === v} onClick={() => onChange(v)}
          className={cx("min-h-9 rounded-full px-3.5 text-[13.5px] font-semibold", value === v ? "bg-primary text-on-primary" : "text-muted hover:text-ink")}>{l}</button>
      ))}
    </span>
  );
}

/** Eine Zeile: wann links, was und wo in der Mitte, rechts «Erledigt» oder öffnen. */
function Row({ e, busy, failed, onDone }: { e: OpenEntry; busy: boolean; failed: boolean; onDone(): void }) {
  return (
    <li className={cx("flex items-stretch border-b border-line", busy && "opacity-60")}>
      <Link href={e.href} className="group flex min-w-0 flex-1 items-center gap-3 py-3.5 pl-3 pr-2 hover:bg-selected md:gap-5">
        <span className={cx("tnum w-[4.5rem] shrink-0 text-[13.5px] leading-tight md:w-24", e.late ? "font-semibold text-danger" : "text-muted")}>
          {e.danger && <Icon name="alert" size={16} className="mb-0.5 text-danger" />}
          {e.when ?? "–"}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[16px] font-semibold leading-snug">{e.title}</span>
          <span className="mt-0.5 block truncate text-[13.5px] text-muted">
            <span className="font-mono text-[12.5px]">{e.code}</span>{e.place ? ` · ${e.place}` : ""} · {e.meta.join(" · ")}
          </span>
          {failed && <span role="alert" className="mt-1 block text-[13.5px] font-semibold text-danger">Ging nicht in einem Tipp. Öffnen und dort abschliessen.</span>}
        </span>
      </Link>
      {e.quick ? (
        <button type="button" onClick={onDone} disabled={busy} aria-label={`${e.title}: erledigt`}
          className="my-2 mr-2 inline-flex shrink-0 items-center gap-1.5 self-center rounded-full border border-control px-3.5 py-2 text-[13.5px] font-semibold hover:border-primary hover:bg-primary hover:text-on-primary">
          <Icon name="check" size={16} /><span className="hidden sm:inline">{busy ? "…" : "Erledigt"}</span>
        </button>
      ) : (
        <Link href={e.href} className="my-2 mr-2 hidden shrink-0 items-center gap-1 self-center rounded-full px-3 py-2 text-[13.5px] font-semibold text-muted hover:bg-selected hover:text-ink sm:inline-flex">
          {e.action}<Icon name="chevron-right" size={16} />
        </Link>
      )}
    </li>
  );
}

/** Plan als Ansicht: Gebäude mit offener Arbeit; ein Tipp filtert die Liste auf das Gebäude. */
function PlanView({ elements, real, tops, entries, onPick }: {
  elements: ReturnType<typeof arealElements>; real: boolean; tops: { id: string; code: string; name: string }[]; entries: OpenEntry[]; onPick(id: string): void;
}) {
  const [sel, setSel] = useState<string | null>(null);
  return (
    <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_280px]">
      <div className="rounded-lg bg-stage p-4 md:p-6">
        <Punktplan marks elements={elements} shapes={real ? undefined : demoSchematic} bounds={real ? undefined : demoSchematicBounds} selectedId={sel} onSelect={setSel} />
      </div>
      <ul className="border-t border-line">
        {tops.map((t) => {
          const n = entries.filter((e) => e.topId === t.id && e.kind !== "issue").length;
          const late = entries.filter((e) => e.topId === t.id && (e.group === "overdue" || e.group === "now")).length;
          return (
            <li key={t.id} className={cx("border-b border-line", sel === t.id && "bg-selected")}>
              <button type="button" onClick={() => onPick(t.id)} onMouseEnter={() => setSel(t.id)} className="flex min-h-14 w-full items-center gap-3 px-3 text-left hover:bg-selected">
                <span className="w-12 font-mono text-[12.5px] text-muted">{t.code}</span>
                <span className="min-w-0 flex-1 truncate font-semibold">{t.name}</span>
                <span className={cx("tnum text-[13.5px]", late ? "font-semibold text-danger" : "text-muted")}>{n}{late ? ` · ${late} überfällig` : ""}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default function HomePage() {
  return <Suspense fallback={<div className="p-4 md:p-8"><Loading /></div>}><Offen /></Suspense>;
}
