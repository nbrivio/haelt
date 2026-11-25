"use client";
import Link from "next/link";
import { useState } from "react";
import { usePersisted } from "@/lib/persist";
import { availableActions, can, dueState, greetingFor, type Asset, type ControlPlan, type Issue, type Location, type Member, type OrderAction, type WorkOrder } from "@a-real/domain";
import { workRank } from "@/lib/next";
import { ControlRow } from "@/components/controls";
import type { WeatherAlert } from "@a-real/data";
import { useApp } from "@/lib/app";
import { fmtWhen, isOverdue, locationCode, locationPath } from "@/lib/format";
import { isTerminal } from "@/components/order-row";
import { cx, Icon, StatusPill, type IconName } from "@/components/ui";

export interface TodayData { orders: WorkOrder[]; issues: Issue[]; locations: Location[]; assets: Asset[]; members: Member[]; plans: ControlPlan[] }


/**
 * «Heute»: was jetzt zählt, in der Reihenfolge der Dringlichkeit. Jede Karte führt zu einer Handlung.
 * Nichts erscheint, wenn es nichts zu tun gibt.
 */
export function Today({ data, alerts, onFocus, onCollapse }: { data: TodayData; alerts: WeatherAlert[]; onFocus(locationId: string): void; onCollapse?(): void }) {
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
  const inbox = issues.filter((i) => i.status === "new");
  const unchecked = assets.filter((a) => a.condition === "unknown" && a.lifecycle === "active");
  const now = new Date();
  const date = new Intl.DateTimeFormat("de-CH", { weekday: "long", day: "numeric", month: "long" }).format(now);
  const duePlans = can(me.role, "control.run") ? data.plans.filter((p) => ["overdue", "today"].includes(dueState(p.nextDueAt))) : [];
  // Früher Arbeitsbeginn: Glätte oder Schnee von heute steht bis 10 Uhr vor allem anderen ausser Gefahr.
  const early = alerts.filter((a) => a.dayIndex === 0 && (a.kind === "snow" || a.kind === "frost") && now.getHours() < 10);
  const later = alerts.filter((a) => !early.includes(a));
  const calm = !critical.length && !next && !inbox.length && !review.length && !alerts.length && !duePlans.length;

  const stats: { n: number; label: string; href: string; bad?: boolean }[] = [
    { n: open.length, label: "offen", href: seeAll ? "/auftraege?f=team" : "/auftraege" },
    { n: overdue.length, label: "überfällig", href: seeAll ? "/auftraege?f=team" : "/auftraege", bad: overdue.length > 0 },
    ...(lead ? [{ n: inbox.length, label: inbox.length === 1 ? "neue Meldung" : "neue Meldungen", href: "/auftraege?f=eingang" }] : []),
  ];

  return (
    <div className="flex flex-col gap-3">
      <header className="relative rounded-lg border border-line bg-surface p-3 lg:shadow-[0_6px_18px_rgb(22_27_25/0.12)]">
        {onCollapse && (
          <button type="button" onClick={onCollapse} aria-label="Heute einklappen" title="Einklappen"
            className="absolute right-1.5 top-1.5 grid h-11 w-11 place-items-center rounded-full text-muted hover:bg-selected hover:text-ink">
            <Icon name="chevron-right" size={20} className="rotate-180" />
          </button>
        )}
        <p className="pl-1 text-[13px] font-medium capitalize text-muted">{date}</p>
        <h1 className="pl-1 pr-10 text-[22px] font-bold leading-[1.15] tracking-[-0.025em]">{greetingFor(now.getHours())}, {me.displayName}.</h1>
        <ul className={cx("mt-2.5 grid gap-px overflow-hidden rounded-md border border-line bg-line", lead ? "grid-cols-3" : "grid-cols-2")}>
          {stats.map((st) => (
            <li key={st.label}>
              <Link href={st.href} className="flex min-h-12 items-baseline gap-1.5 bg-surface px-3 py-2.5 transition-colors duration-[120ms] hover:bg-selected">
                <span className={cx("tnum text-[20px] font-bold leading-none tracking-[-0.03em]", st.bad && "text-danger")}>{st.n}</span>
                <span className="truncate text-[12px] font-medium text-muted">{st.label.startsWith("neue") ? "neu" : st.label}</span>
              </Link>
            </li>
          ))}
        </ul>
      </header>

      {critical.map((o) => (
        <Card key={o.id} tone="danger" icon="alert" kicker="Gefahr" title={o.title} href={`/auftraege/detail?id=${o.id}`}
          meta={place(o.locationId, locations)} onPlace={() => onFocus(o.locationId)}>
          <p className="mt-1 text-[14px]">Notfallprozess vor Ort gilt. Abschluss nur mit Foto und Prüfung durch eine zweite Person.</p>
        </Card>
      ))}

      {early.map((a) => <AlertCard key={`${a.kind}-${a.date}`} alert={a} data={data} />)}

      {next && <Next order={next} data={data} onFocus={onFocus} />}

      {duePlans.length > 0 && (
        <section className="overflow-hidden rounded-lg border border-line bg-surface motion-safe:animate-[ar-rise_320ms_cubic-bezier(0.2,0,0,1)_both]">
          <h2 className="flex min-h-12 items-center gap-1.5 px-4 text-[13px] font-semibold">
            <Icon name="checklist" size={16} />Kontrollen fällig<span className="tnum font-normal text-muted">{duePlans.length}</span>
            <Link href="/kontrollen" className="ml-auto inline-flex min-h-11 items-center gap-1 text-[13px] font-semibold text-muted hover:text-ink">Alle<Icon name="chevron-right" size={16} /></Link>
          </h2>
          <ul className="border-t border-line">{duePlans.slice(0, 3).map((p) => <ControlRow key={p.id} plan={p} locations={locations} canRun compact />)}</ul>
        </section>
      )}

      {later.map((a) => <AlertCard key={`${a.kind}-${a.date}`} alert={a} data={data} />)}

      {lead && inbox.length > 0 && (
        <Card tone="plain" badge icon="message" kicker={`${inbox.length} ${inbox.length === 1 ? "neue Meldung" : "neue Meldungen"}`} title={inbox[0]!.description}
          meta={`${place(inbox[0]!.locationId, locations)} · ${fmtWhen(inbox[0]!.createdAt)}`} href="/auftraege?f=eingang" cta="Sichten" onPlace={() => onFocus(inbox[0]!.locationId)} />
      )}

      {(review.length > 0 || mine.length > 0 || unassigned.length > 0 || others.length > 0) && (
        <div className="overflow-hidden rounded-lg border border-line bg-surface motion-safe:animate-[ar-rise_320ms_cubic-bezier(0.2,0,0,1)_both]">
          {review.length > 0 && <Group title="Zur Prüfung" icon="inspection" orders={review} data={data} onFocus={onFocus} />}
          {mine.length > 0 && <Group title="Danach für dich" icon="user" orders={mine} data={data} onFocus={onFocus} />}
          {unassigned.length > 0 && <Group title="Ohne Zuständigkeit" icon="users" orders={unassigned} data={data} onFocus={onFocus} />}
          {others.length > 0 && <Group title="Im Team" icon="users" orders={others} data={data} onFocus={onFocus} folded0 />}
        </div>
      )}

      {calm && (
        <div className="flex items-center gap-4 rounded-lg border border-line bg-surface p-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/shapes/06-route-ground.svg" alt="" width={40} height={40} />
          <div><p className="font-semibold">Alles erledigt.</p><p className="text-[14px] text-muted">Nichts offen für dich. Neue Meldungen erscheinen hier.</p></div>
        </div>
      )}

      {unchecked.length > 0 && seeAll && (
        <Link href="/inventar?zustand=offen" className="flex min-h-12 items-center gap-2 rounded-lg px-4 text-[14px] text-ink hover:bg-surface/70 lg:bg-surface/90">
          <Icon name="inventory" size={20} className="text-muted" />
          <span className="flex-1">{unchecked.length} {unchecked.length === 1 ? "Objekt ist" : "Objekte sind"} noch nie beurteilt</span>
          <Icon name="chevron-right" size={20} className="text-muted" />
        </Link>
      )}
    </div>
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
    <article className="rounded-lg bg-ground p-4 text-concrete shadow-[0_12px_32px_rgb(22_27_25/0.25)] ring-1 ring-concrete/20 motion-safe:animate-[ar-rise_320ms_cubic-bezier(0.2,0,0,1)_both]">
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

const place = (id: string, locations: Location[]) => `${locationCode(id, locations)} · ${locationPath(id, locations)}`;

function Card({ tone = "plain", badge, badgeTone = "growth", icon, kicker, title, meta, href, cta, children, onPlace }: {
  tone?: "plain" | "danger" | "growth" | "signal"; badge?: boolean; badgeTone?: "growth" | "signal"; icon: IconName; kicker: string; title: string; meta?: string; href?: string; cta?: string; children?: React.ReactNode; onPlace?(): void;
}) {
  const shell = {
    plain: "border-line bg-surface", danger: "border-danger border-2 bg-surface", growth: "border-ground bg-growth", signal: "border-ground bg-signal",
  }[tone];
  return (
    <article className={cx("rounded-lg border p-4 motion-safe:animate-[ar-rise_320ms_cubic-bezier(0.2,0,0,1)_both]", shell)}>
      <p className={cx("flex items-center gap-1.5 text-[13px] font-semibold", tone === "danger" ? "text-danger" : "text-ink", badge && cx("w-fit rounded-full py-0.5 pl-2 pr-2.5", badgeTone === "signal" ? "bg-signal" : "bg-growth"))}><Icon name={icon} size={16} />{kicker}</p>
      <p className="mt-1 text-[17px] font-semibold leading-snug">{title}</p>
      {meta && (onPlace
        ? <button type="button" onClick={onPlace} className="mt-0.5 flex items-center gap-1 text-left text-[14px] text-ink/75 underline decoration-ink/25 underline-offset-4 hover:decoration-ink"><Icon name="pin" size={16} />{meta}</button>
        : <p className="mt-0.5 text-[14px] text-ink/75">{meta}</p>)}
      {children}
      {href && <Link href={href} className="mt-3 inline-flex min-h-11 items-center gap-1.5 text-[15px] font-semibold">{cta ?? "Öffnen"}<Icon name="arrow-right" size={20} /></Link>}
    </article>
  );
}

function Group({ title, icon, orders, data, onFocus, folded0 = false }: { title: string; icon: IconName; orders: WorkOrder[]; data: TodayData; onFocus(id: string): void; folded0?: boolean }) {
  const { me } = useApp();
  const [folded, setFolded] = usePersisted(`heute.${title}`, folded0);
  return (
    <section className="border-t border-line first:border-t-0">
      <h2>
        <button type="button" onClick={() => setFolded(!folded)} aria-expanded={!folded}
          className="flex min-h-12 w-full items-center gap-1.5 px-4 text-left text-[13px] font-semibold hover:bg-selected">
          <Icon name={icon} size={16} />{title}<span className="tnum ml-auto font-normal text-muted">{orders.length}</span>
          <Icon name="chevron-right" size={16} className={cx("text-muted transition-transform duration-[200ms]", !folded && "rotate-90")} />
        </button>
      </h2>
      {!folded && (
        <ul>
          {orders.map((o) => {
            const late = isOverdue(o.dueAt);
            const owner = o.ownerId === me.id ? "du" : data.members.find((m) => m.id === o.ownerId)?.displayName;
            return (
              <li key={o.id} className="flex items-stretch border-t border-line">
                <button type="button" onClick={() => onFocus(o.locationId)} aria-label={`${locationPath(o.locationId, data.locations)} auf dem Areal zeigen`} title="Auf dem Areal zeigen"
                  className="grid w-14 shrink-0 place-items-center font-mono text-[12px] font-medium text-muted hover:bg-selected hover:text-ink">{locationCode(o.locationId, data.locations).split("-")[0]}</button>
                <Link href={`/auftraege/detail?id=${o.id}`} className="flex min-h-14 min-w-0 flex-1 items-center gap-2 py-2.5 pr-3 hover:bg-selected">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{o.title}</span>
                    <span className={cx("block truncate text-[13px]", late ? "font-medium text-danger" : "text-muted")}>
                      {late ? `Überfällig seit ${fmtWhen(o.dueAt!)}` : o.dueAt ? `fällig ${fmtWhen(o.dueAt)}` : locationPath(o.locationId, data.locations)}{owner && owner !== "du" ? ` · ${owner}` : ""}
                    </span>
                  </span>
                  {o.status !== "open" && o.status !== "assigned" && <StatusPill status={o.status} />}
                  <Icon name="chevron-right" size={16} className="text-muted" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** Wetterhinweis mit Vorschlag; die Leitung kann daraus direkt einen Auftrag machen. */
function AlertCard({ alert: a, data }: { alert: WeatherAlert; data: TodayData }) {
  const { repo, me, refresh } = useApp();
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
  return (
    <Card tone={a.severity === "danger" ? "danger" : "plain"} badge={a.severity !== "danger"} badgeTone="signal" icon="alert" kicker="Wetter" title={a.title} meta={a.detail}>
      <p className="mt-2 text-[15px] font-medium">{a.suggestion}.</p>
      {existing ? (
        <Link href={`/auftraege/detail?id=${existing.id}`} className="mt-3 inline-flex min-h-11 items-center gap-1.5 text-[15px] font-semibold"><Icon name="check" size={20} />Auftrag ist angelegt<Icon name="arrow-right" size={20} /></Link>
      ) : can(me.role, "issue.triage") && target ? (
        <button type="button" onClick={create} className="mt-3 inline-flex min-h-12 items-center gap-2 rounded-md bg-ground px-4 text-[15px] font-semibold text-concrete hover:bg-[#2a312e] dark:hover:bg-[#d4e87a]">
          <Icon name="work-order" size={20} />Auftrag «{title}» anlegen
        </button>
      ) : null}
      {error && <p role="alert" className="mt-2 text-[14px] font-medium text-danger">{error}</p>}
    </Card>
  );
}
