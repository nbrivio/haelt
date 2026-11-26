"use client";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { usePersisted } from "@/lib/persist";
import { availableActions, can, dueState, type Asset, type ControlPlan, type Issue, type Location, type Member, type OrderAction, type WorkOrder } from "@a-real/domain";
import { workRank } from "@/lib/next";
import { dueText } from "@/components/controls";
import type { WeatherAlert } from "@a-real/data";
import { useApp } from "@/lib/app";
import { fmtWhen, isOverdue, locationCode, locationPath } from "@/lib/format";
import { isTerminal } from "@/components/order-row";
import { cx, Icon, StatusPill } from "@/components/ui";
import { WeatherGlyph } from "@/components/weather-glyph";

export interface TodayData { orders: WorkOrder[]; issues: Issue[]; locations: Location[]; assets: Asset[]; members: Member[]; plans: ControlPlan[] }

/** Ein Eintrag im Rundgang: Auftrag, fällige Kontrolle oder neue Meldung, alle im selben Format. */
export interface TourItem {
  key: string; kind: "order" | "plan" | "issue"; id: string; locationId: string; code: string; title: string; meta: string;
  bad: boolean; danger: boolean; rank: number; href: string; action?: string; order?: WorkOrder; plan?: ControlPlan; issue?: Issue;
}
export interface TourGroup { id: string; name: string; code: string; items: TourItem[] }
export interface Tour { items: TourItem[]; groups: TourGroup[]; team: TourItem[]; now: TourItem | undefined; open: number; overdue: number; inbox: number; upcoming: ControlPlan | undefined }

/**
 * Der Tag als Rundgang (ADR 0014): was auf mich wartet, nach Gebäude gruppiert. Gebäude mit dem Dringendsten zuerst,
 * innerhalb eines Gebäudes nach Dringlichkeit. Reine Funktion; die Reihenfolge ist ein Vorschlag, jeder Eintrag ist wählbar.
 */
export function buildTour(data: TodayData, me: Member, now = new Date()): Tour {
  const { orders, issues, locations, plans } = data;
  const seeAll = can(me.role, "order.viewAll");
  const lead = can(me.role, "issue.triage");
  const visible = orders.filter((o) => !isTerminal(o) && (seeAll || o.ownerId === me.id));
  const code = (id: string) => locationCode(id, locations);
  const fromOrder = (o: WorkOrder): TourItem => {
    const late = isOverdue(o.dueAt, now);
    const owner = !o.ownerId ? "noch niemand zuständig" : o.ownerId === me.id ? null : data.members.find((m) => m.id === o.ownerId)?.displayName ?? null;
    const when = late ? `überfällig seit ${fmtWhen(o.dueAt!)}` : o.status === "inProgress" ? "in Arbeit" : o.status === "review" ? "wartet auf Prüfung" : o.status === "blocked" ? "blockiert" : o.dueAt ? `fällig ${fmtWhen(o.dueAt)}` : "ohne Termin";
    return { key: `o-${o.id}`, kind: "order", id: o.id, locationId: o.locationId, code: code(o.locationId), title: o.title, meta: [when, owner].filter(Boolean).join(" · "),
      bad: late, danger: o.priority === "critical", rank: workRank(o, me.id, now), href: `/auftraege/detail?id=${o.id}`, order: o };
  };
  const mineOrders = visible.filter((o) => o.ownerId === me.id ? o.status !== "review" || lead : !o.ownerId || (lead && o.status === "review"));
  const teamOrders = visible.filter((o) => !mineOrders.includes(o));
  const duePlans = can(me.role, "control.run") ? plans.filter((p) => ["overdue", "today"].includes(dueState(p.nextDueAt, now))) : [];
  const inbox = lead ? issues.filter((i) => i.status === "new") : [];
  const items: TourItem[] = [
    ...mineOrders.map(fromOrder),
    ...duePlans.map((p): TourItem => {
      const st = dueState(p.nextDueAt, now);
      return { key: `k-${p.id}`, kind: "plan", id: p.id, locationId: p.locationId, code: code(p.locationId), title: p.name, meta: `Kontrolle · ${dueText(p, st).replace(/^Ü/, "ü").replace(/^H/, "h")}`,
        bad: st === "overdue", danger: false, rank: st === "overdue" ? -400 : -150, href: `/kontrollen/durchfuehren?id=${p.id}`, action: "Starten", plan: p };
    }),
    ...inbox.map((i): TourItem => ({ key: `m-${i.id}`, kind: "issue", id: i.id, locationId: i.locationId, code: code(i.locationId), title: i.description, meta: `neue Meldung · ${fmtWhen(i.createdAt)}`,
      bad: false, danger: i.hazard, rank: i.hazard ? -900 : -120, href: `/auftraege?f=eingang&m=${i.id}`, action: "Sichten", issue: i })),
  ].sort((a, b) => a.rank - b.rank);

  // Oberster Ort unter dem Areal (Gebäude oder Aussenzone)
  const byId = new Map(locations.map((l) => [l.id, l]));
  const top = (id: string): Location | undefined => {
    let l = byId.get(id);
    while (l && l.parentId && byId.get(l.parentId)?.type !== "site") l = byId.get(l.parentId);
    return l;
  };
  const groups: TourGroup[] = [];
  for (const it of items) {
    const t = top(it.locationId);
    const gid = t?.id ?? "-";
    let g = groups.find((x) => x.id === gid);
    if (!g) { g = { id: gid, name: t?.name ?? "Areal", code: t?.code ?? "", items: [] }; groups.push(g); }
    g.items.push(it);
  }
  const upcoming = can(me.role, "control.run") ? plans.filter((p) => !duePlans.includes(p)).sort((a, b) => a.nextDueAt.localeCompare(b.nextDueAt))[0] : undefined;
  return { items, groups, team: teamOrders.map(fromOrder).sort((a, b) => a.rank - b.rank), now: items[0], open: visible.length, overdue: visible.filter((o) => isOverdue(o.dueAt, now)).length, inbox: inbox.length, upcoming };
}

/** Nächster Eintrag nach einem Abschluss: zuerst im selben Gebäude, sonst das Dringendste. */
export function nextInTour(tour: Tour, locationId: string, locations: Location[], exceptKey?: string): (TourItem & { same: boolean }) | undefined {
  const byId = new Map(locations.map((l) => [l.id, l]));
  let top = byId.get(locationId);
  while (top && top.parentId && byId.get(top.parentId)?.type !== "site") top = byId.get(top.parentId);
  const same = tour.groups.find((g) => g.id === top?.id)?.items.find((i) => i.key !== exceptKey);
  if (same) return { ...same, same: true };
  const any = tour.items.find((i) => i.key !== exceptKey);
  return any ? { ...any, same: false } : undefined;
}

/** Eine Zeile im Einheitsformat: Ortsnummer · Titel und Zustand · Aktion oder Pfeil. */
export function TourRow({ item: it, href, current, isNow }: { item: TourItem; href: string; current?: boolean; isNow?: boolean }) {
  return (
    <li className={cx("border-t border-line first:border-t-0", current && "bg-selected shadow-[inset_3px_0_0_var(--ar-ui-text)]")}>
      <Link href={href} scroll={false} aria-current={current || undefined} className="flex min-h-14 items-center gap-3 px-4 py-2.5 transition-colors duration-[120ms] hover:bg-selected">
        <span className="w-[62px] shrink-0 font-mono text-[12px] text-muted">{it.code}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-semibold">{it.title}</span>
          <span className={cx("block truncate text-[13px]", it.bad || it.danger ? "font-medium text-danger" : "text-muted")}>{it.danger && <><Icon name="alert" size={16} className="-mt-0.5 mr-1 inline" />Gefahr · </>}{it.meta}</span>
        </span>
        {it.order && ["blocked", "review"].includes(it.order.status) && <StatusPill status={it.order.status} />}
        {isNow ? <span className="shrink-0 rounded-full bg-growth px-2 py-0.5 text-[12px] font-semibold text-[#161B19]">Jetzt</span>
          : <Icon name="chevron-right" size={16} className="shrink-0 text-muted" />}
      </Link>
    </li>
  );
}

/** Der Rundgang als Liste: Gruppen nach Gebäude, darunter «Im Team» eingeklappt. */
export function TourList({ tour, hrefFor, currentKey, skipKey }: { tour: Tour; hrefFor(it: TourItem): string; currentKey?: string; /** Handy: «Jetzt» steht als Block darüber. */ skipKey?: string }) {
  const [teamOpen, setTeamOpen] = usePersisted("heute.team", false);
  return (
    <>
      {tour.groups.map((g) => ({ ...g, items: g.items.filter((it) => it.key !== skipKey) })).filter((g) => g.items.length).map((g) => (
        <TourSection key={g.id} title={g.name} code={g.code} count={g.items.length}>
          {g.items.map((it) => <TourRow key={it.key} item={it} href={hrefFor(it)} current={it.key === currentKey} isNow={it.key === tour.now?.key} />)}
        </TourSection>
      ))}
      {tour.team.length > 0 && (
        <section>
          <h2 className="border-t border-line">
            <button type="button" onClick={() => setTeamOpen(!teamOpen)} aria-expanded={teamOpen} className="flex min-h-11 w-full items-center gap-2 px-4 text-left text-[13px] font-medium text-muted hover:text-ink">
              Im Team<span className="tnum">· {tour.team.length}</span><Icon name="chevron-right" size={16} className={cx("ml-auto transition-transform duration-[200ms]", teamOpen && "rotate-90")} />
            </button>
          </h2>
          {teamOpen && <ul className="border-t border-line">{tour.team.map((it) => <TourRow key={it.key} item={it} href={hrefFor(it)} current={it.key === currentKey} />)}</ul>}
        </section>
      )}
    </>
  );
}
function TourSection({ title, code, count, children }: { title: string; code: string; count: number; children: ReactNode }) {
  return (
    <section>
      <h2 className="flex min-h-9 items-end gap-2 border-t border-line bg-canvas px-4 pb-1.5 pt-3 text-[13px] font-medium text-muted">
        <span className="truncate text-ink">{title}</span><span className="font-mono text-[12px]">{code}</span><span className="tnum ml-auto">{count}</span>
      </h2>
      <ul className="border-t border-line">{children}</ul>
    </section>
  );
}

/** «Jetzt» für Kontrolle oder Meldung auf dem Handy: gleicher Block wie beim Auftrag, eine Aktion. */
export function NowBlock({ item: it, locations }: { item: TourItem; locations: Location[] }) {
  return (
    <article className="rounded-[12px] bg-ground p-4 text-concrete">
      <p className="flex items-center gap-2 text-[13px] font-semibold text-growth"><span className="h-1 w-6 bg-growth" aria-hidden />Jetzt</p>
      <p className="mt-2 text-[13px] text-sky"><span className="font-mono">{it.code}</span> · {locationPath(it.locationId, locations)}</p>
      <p className="mt-1 text-[20px] font-bold leading-tight tracking-[-0.02em]">{it.title}</p>
      <p className={cx("mt-1 text-[14px]", it.bad || it.danger ? "font-semibold text-[#ff9d95]" : "text-sky")}>{it.danger ? "Gefahr · " : ""}{it.meta}</p>
      <Link href={it.href} className="mt-4 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-growth px-4 text-[16px] font-semibold text-[#161B19] hover:bg-[#d4e87a] sm:w-auto">
        {it.action ?? "Öffnen"}<Icon name="arrow-right" size={20} />
      </Link>
    </article>
  );
}

/** Die eine nächste Handlung. Starten und Übernehmen gehen direkt von hier. */
export function Next({ order: o, data }: { order: WorkOrder; data: TodayData }) {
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
      <p className="flex items-center gap-2 text-[13px] font-semibold text-growth"><span className="h-1 w-6 bg-growth" aria-hidden />Jetzt{o.status === "inProgress" && <span className="font-medium text-sky">· in Arbeit</span>}</p>
      <Link href={`/areal?ort=${o.locationId}`} className="mt-2 flex min-h-9 items-center gap-1.5 text-[13px] text-sky underline decoration-sky/40 underline-offset-4 hover:decoration-sky">
        <Icon name="pin" size={16} /><span className="font-mono">{locationCode(o.locationId, data.locations)}</span> · {locationPath(o.locationId, data.locations)}
      </Link>
      <Link href={`/auftraege/detail?id=${o.id}`} className="mt-1 block text-[22px] font-bold leading-tight tracking-[-0.02em] hover:underline hover:decoration-growth hover:underline-offset-4">{o.title}</Link>
      <p className={cx("mt-1 text-[14px]", late ? "font-semibold text-[#ff9d95]" : "text-sky")}>
        {late ? `Überfällig seit ${fmtWhen(o.dueAt!)}` : o.dueAt ? `Fällig ${fmtWhen(o.dueAt)}` : "Ohne Termin"}{!o.ownerId ? " · noch niemand zuständig" : o.ownerId === me.id ? " · dir zugewiesen" : ""}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        {quick ? (
          <button type="button" onClick={() => void go()} disabled={busy}
            className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-full bg-growth px-5 text-[16px] font-semibold text-ground transition-colors duration-[120ms] hover:bg-[#d4e87a] disabled:opacity-60 sm:flex-none">
            <Icon name={quick.type === "start" ? "maintenance" : "user"} size={20} />{busy ? "…" : quick.type === "start" ? "Jetzt starten" : "Übernehmen"}
          </button>
        ) : null}
        <Link href={`/auftraege/detail?id=${o.id}`}
          className={cx("inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-5 text-[15px] font-semibold transition-colors duration-[120ms]", quick ? "border border-concrete/40 hover:bg-white/10" : "flex-1 bg-growth text-ground hover:bg-[#d4e87a] sm:flex-none")}>
          {quick ? "Details" : "Öffnen"}<Icon name="arrow-right" size={20} />
        </Link>
      </div>
      {error && <p role="alert" className="mt-2 text-[14px] font-medium text-[#ff9d95]">{error}</p>}
    </article>
  );
}

/** Hinweisstreifen: eine Zeile mit Sofortmassnahme; ein Tipp zeigt Details und (Leitung) «Auftrag anlegen». */
export function Hint({ alert: a, more = [], data }: { alert: WeatherAlert; more?: WeatherAlert[]; data: TodayData }) {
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
