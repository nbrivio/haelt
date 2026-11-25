"use client";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { usePersisted } from "@/lib/persist";
import { availableActions, can, dueState, greetingFor, type Asset, type ControlPlan, type Issue, type Location, type Member, type OrderAction, type WorkOrder } from "@a-real/domain";
import { workRank } from "@/lib/next";
import { dueText } from "@/components/controls";
import type { WeatherAlert } from "@a-real/data";
import { useApp } from "@/lib/app";
import { fmtWhen, isOverdue, locationCode, locationPath } from "@/lib/format";
import { isTerminal } from "@/components/order-row";
import { cx, Icon, StatusPill, type IconName } from "@/components/ui";
import { WeatherGlyph } from "@/components/weather-glyph";

export interface TodayData { orders: WorkOrder[]; issues: Issue[]; locations: Location[]; assets: Asset[]; members: Member[]; plans: ControlPlan[] }

/**
 * «Heute» als eine Fläche in fünf Zonen (Version 0.9, Nachtrag ADR 0008):
 * 1 Kopf mit Kennzahlen · 2 Hinweisstreifen (Wetter) · 3 Gefahr bzw. «Als Nächstes» ·
 * 4 Listen im Einheitsformat · 5 feste Fusszeile. Als Leiste über dem Areal (panel) mit eigenem Scrollbereich,
 * auf dem Handy als Seite. Nichts erscheint, wenn es nichts zu tun gibt.
 */
export function Today({ data, alerts, onFocus, onCollapse, panel = false }: { data: TodayData; alerts: WeatherAlert[]; onFocus(locationId: string): void; onCollapse?(): void; panel?: boolean }) {
  const { me } = useApp();
  const { orders, issues, locations, assets } = data;
  const seeAll = can(me.role, "order.viewAll");
  const lead = can(me.role, "issue.triage");
  const open = orders.filter((o) => !isTerminal(o) && (seeAll || o.ownerId === me.id));
  const critical = open.filter((o) => o.priority === "critical");
  // «Als Nächstes»: die eine Sache, die jetzt am meisten zählt (meine oder ohne Zuständigkeit).
  const next = open.filter((o) => o.priority !== "critical" && o.status !== "review" && (o.ownerId === me.id || !o.ownerId))
    .sort((a, b) => workRank(a, me.id) - workRank(b, me.id))[0];
  const rest = (o: WorkOrder) => o.id !== next?.id && o.priority !== "critical";
  const mine = open.filter((o) => o.ownerId === me.id && o.status !== "review" && rest(o)).sort((a, b) => workRank(a, me.id) - workRank(b, me.id));
  const review = lead ? open.filter((o) => o.status === "review" && rest(o)) : [];
  const unassigned = open.filter((o) => !o.ownerId && rest(o)).sort((a, b) => workRank(a, me.id) - workRank(b, me.id));
  const others = seeAll ? open.filter((o) => o.ownerId && o.ownerId !== me.id && o.status !== "review" && rest(o)) : [];
  const overdue = open.filter((o) => isOverdue(o.dueAt));
  const inbox = issues.filter((i) => i.status === "new").sort((a, b) => Number(b.hazard) - Number(a.hazard));
  const unchecked = assets.filter((a) => a.condition === "unknown" && a.lifecycle === "active");
  const now = new Date();
  const date = new Intl.DateTimeFormat("de-CH", { weekday: "long", day: "numeric", month: "long" }).format(now);
  const duePlans = can(me.role, "control.run") ? data.plans.filter((p) => ["overdue", "today"].includes(dueState(p.nextDueAt))) : [];
  // Hinweise: gefährliche und (vor 10 Uhr) Glätte/Schnee von heute zuerst.
  const early = (a: WeatherAlert) => a.dayIndex === 0 && (a.kind === "snow" || a.kind === "frost") && now.getHours() < 10;
  const hints = [...alerts].sort((a, b) => Number(early(b)) - Number(early(a)) || Number(b.severity === "danger") - Number(a.severity === "danger") || a.dayIndex - b.dayIndex);
  const calm = !critical.length && !next && !inbox.length && !review.length && !alerts.length && !duePlans.length;
  const ordersHref = seeAll ? "/auftraege?f=team" : "/auftraege";

  const chips: { n: number; label: string; href: string; bad?: boolean }[] = [
    { n: open.length, label: "offen", href: ordersHref },
    { n: overdue.length, label: "überfällig", href: ordersHref, bad: overdue.length > 0 },
    ...(lead ? [{ n: inbox.length, label: "neu", href: "/auftraege?f=eingang" }] : []),
  ];

  const head = (
    <header className={cx(panel ? "px-4 pb-3 pt-3" : "px-1 pb-3 pt-1")}>
      <div className="flex min-h-9 items-center gap-2">
        <p className="flex-1 text-[13px] font-medium capitalize text-muted">{date}</p>
        {onCollapse && (
          <button type="button" onClick={onCollapse} className="-mr-2 inline-flex min-h-9 shrink-0 items-center rounded-full px-3 text-[13px] font-semibold text-muted transition-colors hover:bg-selected hover:text-ink">
            Ausblenden
          </button>
        )}
      </div>
      <h1 className="text-[20px] font-bold leading-tight tracking-[-0.02em]">{greetingFor(now.getHours())}, {me.displayName}</h1>
      <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Kennzahlen">
        {chips.map((c) => (
          <li key={c.label}>
            <Link href={c.href} className={cx("inline-flex min-h-9 items-center gap-1 rounded-full border border-line bg-surface px-3 text-[13px] transition-colors duration-[120ms] hover:bg-selected", c.bad ? "text-danger" : "text-muted")}>
              <span className={cx("tnum text-[15px] font-bold", c.bad ? "text-danger" : "text-ink")}>{c.n}</span>{c.label}
            </Link>
          </li>
        ))}
      </ul>
    </header>
  );

  const body = (
    <div className={cx("flex flex-col gap-3", panel ? "px-3 pb-4" : "")}>
      {critical.map((o) => (
        <Link key={o.id} href={`/auftraege/detail?id=${o.id}`} className="block rounded-[12px] border-2 border-danger bg-surface p-4 hover:bg-selected motion-safe:animate-[ar-rise_320ms_cubic-bezier(0.2,0,0,1)_both]">
          <p className="flex items-center gap-1.5 text-[13px] font-semibold text-danger"><Icon name="alert" size={16} />Gefahr</p>
          <p className="mt-0.5 text-[13px] text-muted"><span className="font-mono">{locationCode(o.locationId, locations)}</span> · {locationPath(o.locationId, locations)}</p>
          <p className="mt-0.5 text-[18px] font-bold leading-tight">{o.title}</p>
          <p className="mt-1 text-[14px]">Notfallprozess vor Ort gilt. Abschluss nur mit Foto und Prüfung durch eine zweite Person.</p>
        </Link>
      ))}

      {hints[0] && <Hint alert={hints[0]} more={hints.slice(1)} data={data} />}

      {next && <Next order={next} data={data} onFocus={onFocus} />}

      {lead && inbox.length > 0 && (
        <Group title="Eingang" icon="message" count={inbox.length} href="/auftraege?f=eingang">
          {inbox.slice(0, 3).map((i) => (
            <Row key={i.id} code={locationCode(i.locationId, locations)} onCode={() => onFocus(i.locationId)} href={`/auftraege?f=eingang&m=${i.id}`}
              title={i.description} meta={`${i.hazard ? "Gefahr · " : ""}${fmtWhen(i.createdAt)}`} bad={i.hazard} action="Sichten" />
          ))}
        </Group>
      )}

      {duePlans.length > 0 && (
        <Group title="Kontrollen fällig" icon="checklist" count={duePlans.length} href="/kontrollen">
          {duePlans.slice(0, 4).map((p) => {
            const st = dueState(p.nextDueAt);
            return (
              <Row key={p.id} code={locationCode(p.locationId, locations).split("-")[0] ?? ""} onCode={() => onFocus(p.locationId)} href={`/kontrollen/durchfuehren?id=${p.id}`}
                title={p.name} meta={dueText(p, st)} bad={st === "overdue"} action="Starten" />
            );
          })}
        </Group>
      )}

      {review.length > 0 && <OrderGroup title="Zur Prüfung" icon="inspection" orders={review} data={data} onFocus={onFocus} />}
      {mine.length > 0 && <OrderGroup title="Danach für dich" icon="user" orders={mine} data={data} onFocus={onFocus} />}
      {unassigned.length > 0 && <OrderGroup title="Ohne Zuständigkeit" icon="users" orders={unassigned} data={data} onFocus={onFocus} />}
      {others.length > 0 && <OrderGroup title="Im Team" icon="users" orders={others} data={data} onFocus={onFocus} folded0 />}

      {calm && (
        <div className="flex items-center gap-4 rounded-[12px] border border-line bg-surface p-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/shapes/06-route-ground.svg" alt="" width={40} height={40} className="dark:invert" />
          <div><p className="font-semibold">Alles erledigt.</p><p className="text-[14px] text-muted">Nichts offen für dich. Neue Meldungen erscheinen hier.</p></div>
        </div>
      )}

      {unchecked.length > 0 && seeAll && (
        <Link href="/inventar?zustand=offen" className="flex min-h-12 items-center gap-2 rounded-[12px] px-3 text-[14px] text-muted hover:bg-selected hover:text-ink">
          <Icon name="inventory" size={20} />
          <span className="flex-1">{unchecked.length} {unchecked.length === 1 ? "Objekt ist" : "Objekte sind"} noch nie beurteilt</span>
          <Icon name="chevron-right" size={20} />
        </Link>
      )}
    </div>
  );

  const foot = (
    <Link href={ordersHref} className={cx("flex min-h-12 items-center gap-2 font-semibold transition-colors duration-[120ms] hover:bg-selected",
      panel ? "border-t border-line bg-surface px-4" : "mt-3 rounded-[12px] border border-line bg-surface px-4")}>
      Alle Aufträge<Icon name="arrow-right" size={20} />
      <span className="tnum ml-auto text-[13px] font-normal text-muted">{open.length} offen{duePlans.length ? ` · ${duePlans.length} ${duePlans.length === 1 ? "Kontrolle" : "Kontrollen"}` : ""}</span>
    </Link>
  );

  if (!panel) return <div>{head}{body}{foot}</div>;
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-[20px] border border-line bg-canvas shadow-[0_18px_48px_rgb(22_27_25/0.28)]">
      {head}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain [scrollbar-width:thin]">{body}</div>
      {foot}
    </div>
  );
}

/** Abschnitt mit Titel und Liste im Einheitsformat; Titel bleibt beim Scrollen stehen. */
function Group({ title, icon, count, href, children, folded, onToggle }: { title: string; icon: IconName; count: number; href?: string; children: ReactNode; folded?: boolean; onToggle?(): void }) {
  const label = <><Icon name={icon} size={16} />{title}<span className="tnum font-normal">· {count}</span></>;
  return (
    <section>
      <h2 className="z-10 flex min-h-10 lg:sticky lg:top-0 items-center gap-1.5 bg-canvas px-1 text-[13px] font-semibold text-muted">
        {onToggle
          ? <button type="button" onClick={onToggle} aria-expanded={!folded} className="flex min-h-10 flex-1 items-center gap-1.5 text-left hover:text-ink">{label}<Icon name="chevron-right" size={16} className={cx("ml-auto transition-transform duration-[200ms]", !folded && "rotate-90")} /></button>
          : <>{label}{href && <Link href={href} className="ml-auto inline-flex min-h-10 items-center gap-0.5 hover:text-ink">Alle<Icon name="chevron-right" size={16} /></Link>}</>}
      </h2>
      {!folded && <ul className="overflow-hidden rounded-[12px] border border-line bg-surface">{children}</ul>}
    </section>
  );
}

/** Eine Zeile: Nummer (zeigt den Ort auf dem Areal), Titel, Status, rechts Aktion oder Pfeil. */
function Row({ code, onCode, href, title, meta, bad, action, status }: { code: string; onCode(): void; href: string; title: string; meta: string; bad?: boolean; action?: string; status?: ReactNode }) {
  return (
    <li className="flex items-stretch border-t border-line first:border-t-0">
      <button type="button" onClick={onCode} title="Auf dem Areal zeigen" aria-label={`${code} auf dem Areal zeigen`}
        className="grid w-14 shrink-0 place-items-center font-mono text-[12px] font-medium text-muted hover:bg-selected hover:text-ink">{code}</button>
      <Link href={href} className="flex min-h-14 min-w-0 flex-1 items-center gap-2 py-2.5 pr-3 hover:bg-selected">
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{title}</span>
          <span className={cx("block truncate text-[13px]", bad ? "font-medium text-danger" : "text-muted")}>{meta}</span>
        </span>
        {status}
        {action
          ? <span className="inline-flex min-h-9 shrink-0 items-center rounded-full border border-control px-3 text-[13px] font-semibold">{action}</span>
          : <Icon name="chevron-right" size={16} className="shrink-0 text-muted" />}
      </Link>
    </li>
  );
}

function OrderGroup({ title, icon, orders, data, onFocus, folded0 = false }: { title: string; icon: IconName; orders: WorkOrder[]; data: TodayData; onFocus(id: string): void; folded0?: boolean }) {
  const { me } = useApp();
  const [folded, setFolded] = usePersisted(`heute.${title}`, folded0);
  return (
    <Group title={title} icon={icon} count={orders.length} folded={folded} onToggle={() => setFolded(!folded)}>
      {orders.map((o) => {
        const late = isOverdue(o.dueAt);
        const owner = o.ownerId === me.id ? null : data.members.find((m) => m.id === o.ownerId)?.displayName;
        const when = late ? `Überfällig seit ${fmtWhen(o.dueAt!)}` : o.dueAt ? `fällig ${fmtWhen(o.dueAt)}` : locationPath(o.locationId, data.locations);
        return (
          <Row key={o.id} code={locationCode(o.locationId, data.locations).split("-")[0] ?? ""} onCode={() => onFocus(o.locationId)} href={`/auftraege/detail?id=${o.id}`}
            title={o.title} meta={`${when}${owner ? ` · ${owner}` : ""}`} bad={late}
            status={o.status !== "open" && o.status !== "assigned" ? <StatusPill status={o.status} /> : undefined} />
        );
      })}
    </Group>
  );
}

/** Die eine nächste Handlung. Starten und Übernehmen gehen direkt von hier. */
function Next({ order: o, data, onFocus }: { order: WorkOrder; data: TodayData; onFocus(id: string): void }) {
  const { repo, me, refresh } = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const acts = availableActions(o, me);
  const quick: OrderAction | null = acts.includes("start") ? { type: "start" } : acts.includes("assign") && me.role !== "lead" ? { type: "assign", ownerId: me.id } : null;
  const late = isOverdue(o.dueAt);
  const go = async () => {
    if (!quick) return;
    setBusy(true); setError(null);
    const res = await repo.transition(o.id, o.version, quick, [], me);
    setBusy(false);
    if (res.ok) refresh(); else setError(res.message ?? "Das hat nicht geklappt.");
  };
  return (
    <article className="rounded-[12px] bg-ground p-4 text-concrete ring-1 ring-black/5 dark:ring-white/10 motion-safe:animate-[ar-rise_320ms_cubic-bezier(0.2,0,0,1)_both]">
      <p className="flex items-center gap-2 text-[13px] font-semibold text-growth"><span className="h-1 w-6 bg-growth" aria-hidden />Als Nächstes{o.status === "inProgress" && <span className="font-medium text-sky">· in Arbeit</span>}</p>
      <button type="button" onClick={() => onFocus(o.locationId)} className="mt-2 flex min-h-9 items-center gap-1.5 text-left text-[13px] text-sky underline decoration-sky/40 underline-offset-4 hover:decoration-sky">
        <Icon name="pin" size={16} /><span className="font-mono">{locationCode(o.locationId, data.locations)}</span> · {locationPath(o.locationId, data.locations)}
      </button>
      <Link href={`/auftraege/detail?id=${o.id}`} className="mt-1 block text-[22px] font-bold leading-tight tracking-[-0.02em] hover:underline hover:decoration-growth hover:underline-offset-4">{o.title}</Link>
      <p className={cx("mt-1 text-[14px]", late ? "font-semibold text-signal" : "text-sky")}>
        {late ? `Überfällig seit ${fmtWhen(o.dueAt!)}` : o.dueAt ? `Fällig ${fmtWhen(o.dueAt)}` : "Ohne Termin"}{!o.ownerId ? " · noch niemand zuständig" : o.ownerId === me.id ? " · dir zugewiesen" : ""}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        {quick ? (
          <button type="button" onClick={() => void go()} disabled={busy}
            className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-md bg-growth px-4 text-[16px] font-semibold text-ground transition-colors duration-[120ms] hover:bg-[#d4e87a] disabled:opacity-60 sm:flex-none">
            <Icon name={quick.type === "start" ? "maintenance" : "user"} size={20} />{busy ? "…" : quick.type === "start" ? "Jetzt starten" : "Übernehmen"}
          </button>
        ) : null}
        <Link href={`/auftraege/detail?id=${o.id}`}
          className={cx("inline-flex min-h-12 items-center justify-center gap-2 rounded-md px-4 text-[15px] font-semibold transition-colors duration-[120ms]", quick ? "border border-concrete/40 hover:bg-white/10" : "flex-1 bg-growth text-ground hover:bg-[#d4e87a] sm:flex-none")}>
          {quick ? "Details" : "Öffnen"}<Icon name="arrow-right" size={20} />
        </Link>
      </div>
      {error && <p role="alert" className="mt-2 text-[14px] font-medium text-signal">{error}</p>}
    </article>
  );
}

/** Hinweisstreifen: eine Zeile mit Sofortmassnahme; ein Tipp zeigt Details und (Leitung) «Auftrag anlegen». */
function Hint({ alert: a, more = [], data }: { alert: WeatherAlert; more?: WeatherAlert[]; data: TodayData }) {
  const { repo, me, refresh } = useApp();
  const [open, setOpen] = useState(false);
  const title = `${a.kind === "snow" || a.kind === "frost" ? "Winterdienst" : a.title.replace(/^(Heute|Morgen|Übermorgen) /, "")} ${new Date(`${a.date}T12:00:00`).toLocaleDateString("de-CH", { day: "2-digit", month: "2-digit" })}`;
  const existing = data.orders.find((o) => o.title === title && !isTerminal(o));
  const [error, setError] = useState<string | null>(null);
  const target = data.locations.find((l) => l.type === "zone" && !l.archivedAt) ?? data.locations.find((l) => l.type === "site" && !l.archivedAt);
  const create = async () => {
    if (!target) return;
    // Fällig um 06:00 Ortszeit am betroffenen Tag (bei «heute» sofort)
    const due = a.dayIndex === 0 ? new Date() : new Date(`${a.date}T06:00:00`);
    const res = await repo.createOrder({ title, locationId: target.id, assetId: null, priority: a.severity === "danger" ? "critical" : "high", ownerId: null, dueAt: due.toISOString() }, me);
    if (res.ok) refresh(); else setError(res.message ?? "Der Auftrag konnte nicht angelegt werden.");
  };
  const sky = a.kind === "snow" ? "snow" : a.kind === "frost" ? "fog" : a.kind === "thunder" ? "thunder" : a.kind === "heavyRain" ? "rain" : null;
  const strong = a.severity === "danger" || a.dayIndex === 0;
  return (
    <div className={cx("overflow-hidden rounded-[12px] text-[#161B19]", strong ? "bg-signal" : "border border-line bg-surface text-ink")}>
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open}
        className="flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left">
        <span className={cx("grid h-9 w-9 shrink-0 place-items-center rounded-full", strong ? "bg-[#161B19]/10" : "bg-signal text-[#161B19]")}>
          {sky ? <WeatherGlyph sky={sky} size={20} /> : <Icon name="alert" size={20} />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold leading-tight">{a.title}</span>
          <span className="block truncate text-[13px]">{existing ? "Auftrag ist angelegt" : a.suggestion}{more.length ? ` · +${more.length} weitere` : ""}</span>
        </span>
        <Icon name="chevron-right" size={20} className={cx("shrink-0 transition-transform duration-[200ms]", open && "rotate-90")} />
      </button>
      {open && (
        <div className="px-3 pb-3 pl-[60px] text-[14px]">
          <p>{a.detail}. {a.suggestion}.</p>
          {existing ? (
            <Link href={`/auftraege/detail?id=${existing.id}`} className="mt-2 inline-flex min-h-11 items-center gap-1.5 font-semibold underline underline-offset-4">Zum Auftrag<Icon name="arrow-right" size={16} /></Link>
          ) : can(me.role, "issue.triage") && target ? (
            <button type="button" onClick={() => void create()} className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-full bg-[#161B19] px-4 font-semibold text-[#F5F6F3] hover:bg-[#2a312e]">
              <Icon name="work-order" size={20} />Auftrag «{title}» anlegen
            </button>
          ) : null}
          {error && <p role="alert" className="mt-2 font-medium text-[#8a252a]">{error}</p>}
          {more.length > 0 && (
            <ul className="mt-3 border-t border-[#161B19]/15 pt-2">
              {more.map((m) => (
                <li key={`${m.kind}-${m.date}`} className="py-1.5"><span className="font-semibold">{m.title}</span> · {m.suggestion}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
