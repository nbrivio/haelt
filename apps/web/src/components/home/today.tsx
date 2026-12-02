"use client";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { usePersisted } from "@/lib/persist";
import { availableActions, can, dueState, stockState, type Asset, type Contact, type ControlPlan, type Issue, type Location, type Member, type OrderAction, type StockItem, type WorkOrder } from "@a-real/domain";
import { workRank } from "@/lib/next";
import { dueText } from "@/components/controls";
import type { WeatherAlert } from "@a-real/data";
import { useApp } from "@/lib/app";
import { fmtDateTime, fmtWhen, isOverdue, locationCode, locationPath } from "@/lib/format";
import { isTerminal } from "@/components/order-row";
import { cx, Icon, LateDot, StatusPill } from "@/components/ui";

export interface TodayData { orders: WorkOrder[]; issues: Issue[]; locations: Location[]; assets: Asset[]; members: Member[]; plans: ControlPlan[]; contacts?: Contact[]; stock?: StockItem[] }

/** Ein Eintrag im Rundgang: Auftrag, fällige Kontrolle oder neue Meldung, alle im selben Format. */
export interface TourItem {
  key: string; kind: "order" | "plan" | "issue" | "stock"; id: string; locationId: string; code: string; title: string; meta: string;
  /** Gebäude oder Aussenzone. */ place: string;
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
    const owner = !o.ownerId ? "nicht zugewiesen" : o.ownerId === me.id ? null : data.members.find((m) => m.id === o.ownerId)?.displayName ?? null;
    const firm = o.waitContactId ? data.contacts?.find((c) => c.id === o.waitContactId)?.name : null;
    const ask = o.status === "blocked" && !!o.waitUntil && new Date(o.waitUntil) <= now;
    const when = ask ? `${firm ?? "Firma"} nachfragen · zugesagt bis ${fmtWhen(o.waitUntil!)}`
      : late ? `fällig seit ${fmtWhen(o.dueAt!)}` : o.status === "inProgress" ? "in Arbeit" : o.status === "review" ? "zur Prüfung" : o.status === "blocked" ? (firm ? `wartet auf ${firm}` : "blockiert") : o.dueAt ? `fällig ${fmtWhen(o.dueAt)}` : "ohne Termin";
    return { key: `o-${o.id}`, place: "", kind: "order", id: o.id, locationId: o.locationId, code: code(o.locationId), title: o.title, meta: [when, owner].filter(Boolean).join(" · "),
      bad: late || ask, danger: o.priority === "critical", rank: workRank(o, me.id, now) - (ask ? 250 : 0), href: `/auftraege/detail?id=${o.id}`, order: o };
  };
  // «Wartet auf Firma» mit Datum in der Zukunft: nicht meine Arbeit heute. Ab dem Datum steht der Auftrag wieder hier.
  const waiting = (o: WorkOrder) => o.status === "blocked" && !!o.waitUntil && new Date(o.waitUntil) > now;
  const mineOrders = visible.filter((o) => !waiting(o) && (o.ownerId === me.id ? o.status !== "review" || lead : !o.ownerId || (lead && o.status === "review")));
  const teamOrders = visible.filter((o) => !mineOrders.includes(o));
  const duePlans = can(me.role, "control.run") ? plans.filter((p) => ["overdue", "today"].includes(dueState(p.nextDueAt, now))) : [];
  const inbox = lead ? issues.filter((i) => i.status === "new") : [];
  const items: TourItem[] = [
    ...mineOrders.map(fromOrder),
    ...duePlans.map((p): TourItem => {
      const st = dueState(p.nextDueAt, now);
      // Der Tag hat eine Uhr: Öffnungsrunde und Winterdienst vor Schulbeginn zuerst, die Schliessrunde am Abend.
      const minutes = (new Date(p.nextDueAt).getTime() - now.getTime()) / 60_000;
      const timed = st === "today" && minutes <= 60;
      const time = new Date(p.nextDueAt).toLocaleTimeString("de-CH", { hour: "2-digit", minute: "2-digit" });
      const meta = st === "overdue" ? dueText(p, st).replace(/^Überfällig seit/, "fällig seit") : minutes > 0 ? `heute ${time}` : `seit ${time}`;
      return { key: `k-${p.id}`, place: "", kind: "plan", id: p.id, locationId: p.locationId, code: code(p.locationId), title: p.name, meta: `Kontrolle · ${meta}`,
        bad: st === "overdue" || (timed && minutes < 0), danger: false, rank: timed ? -700 + Math.max(-60, Math.min(60, minutes)) : st === "overdue" ? -400 : -20 + minutes / 1000,
        href: `/kontrollen/durchfuehren?id=${p.id}`, action: "Starten", plan: p };
    }),
    // Verbrauchsmaterial unter Mindestbestand: eine Zeile, nicht eine pro Artikel.
    ...(() => {
      const low = can(me.role, "stock.edit") ? (data.stock ?? []).filter((i) => !i.archivedAt && stockState(i) !== "ok") : [];
      if (!low.length) return [];
      const first = low[0]!;
      return [{ key: "s-nachbestellen", place: "", kind: "stock" as const, id: "nachbestellen", locationId: first.locationId, code: code(first.locationId), title: "Nachbestellen",
        meta: `Material · ${low.map((i) => i.name).slice(0, 3).join(", ")}${low.length > 3 ? ` und ${low.length - 3} weitere` : ""}`,
        bad: low.some((i) => stockState(i) === "out" || stockState(i) === "check"), danger: false, rank: -15, href: "/lager", action: "Ansehen" }];
    })(),
    ...inbox.map((i): TourItem => ({ key: `m-${i.id}`, place: "", kind: "issue", id: i.id, locationId: i.locationId, code: code(i.locationId), title: i.description, meta: `Meldung · ${fmtWhen(i.createdAt)}`,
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
    it.place = t?.name ?? "";
    const gid = t?.id ?? "-";
    let g = groups.find((x) => x.id === gid);
    if (!g) { g = { id: gid, name: t?.name ?? "Areal", code: t?.code ?? "", items: [] }; groups.push(g); }
    g.items.push(it);
  }
  const upcoming = can(me.role, "control.run") ? plans.filter((p) => !duePlans.includes(p)).sort((a, b) => a.nextDueAt.localeCompare(b.nextDueAt))[0] : undefined;
  return { items, groups, team: [...teamOrders, ...visible.filter((o) => waiting(o) && mineOrders.indexOf(o) === -1 && (o.ownerId === me.id || lead))].filter((o, i, a) => a.indexOf(o) === i).map(fromOrder).map((it) => ({ ...it, place: top(it.locationId)?.name ?? "" })).sort((a, b) => a.rank - b.rank), now: items[0], open: visible.length, overdue: visible.filter((o) => isOverdue(o.dueAt, now)).length, inbox: inbox.length, upcoming };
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

/** Reihenfolge, wie sie angezeigt wird: Gebäude für Gebäude. */
export const tourOrder = (tour: Tour): TourItem[] => tour.groups.flatMap((g) => g.items);
const two = (n: number) => String(n).padStart(2, "0");

/** Eine Zeile: Nummer in der Reihenfolge, Titel, Ort mit Nummer, Zustand. */
function TourRow({ item: it, nr, href, current, isNow }: { item: TourItem; nr?: number; href: string; current?: boolean; isNow?: boolean }) {
  return (
    <li className={cx("border-t border-line", current && "bg-selected")}>
      <Link href={href} scroll={false} aria-current={current || undefined} className="flex min-h-16 items-start gap-4 rounded-sm px-3 py-4 transition-colors duration-[120ms] hover:bg-selected">
        <span className="tnum w-11 shrink-0 font-display text-[29px] font-light leading-none text-muted" aria-hidden>{nr ? two(nr) : "–"}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-[16px] font-semibold leading-snug">{it.title}</span>
          <span className="mt-1 block text-[13.5px] text-muted">{it.place ? `${it.place} · ` : ""}<span className="font-mono">{it.code}</span></span>
          <span className={cx("mt-1 flex items-center gap-2 text-[13.5px]", it.danger ? "font-semibold text-danger" : "text-muted")}>
            {it.danger ? <Icon name="alert" size={16} /> : it.bad ? <LateDot /> : null}{it.danger ? "Gefahr · " : ""}{it.meta}
          </span>
        </span>
        {it.order && ["blocked", "review"].includes(it.order.status) && <StatusPill status={it.order.status} />}
        {isNow && <span className="shrink-0 rounded-full bg-primary px-2.5 py-1 text-[12.5px] font-semibold text-on-primary">Jetzt</span>}
      </Link>
    </li>
  );
}

/** Der Tag als nummerierte Liste, darunter «Im Team» eingeklappt. */
export function TourList({ tour, hrefFor, currentKey, skipKey }: { tour: Tour; hrefFor(it: TourItem): string; currentKey?: string; /** Handy: «Jetzt» steht oben auf der Fläche. */ skipKey?: string }) {
  const [teamOpen, setTeamOpen] = usePersisted("heute.team", false);
  const rows = tourOrder(tour);
  return (
    <>
      <ul className="border-b border-line">
        {rows.map((it, i) => it.key === skipKey ? null : <TourRow key={it.key} item={it} nr={i + 1} href={hrefFor(it)} current={it.key === currentKey} isNow={it.key === tour.now?.key} />)}
      </ul>
      {tour.team.length > 0 && (
        <section>
          <h2>
            <button type="button" onClick={() => setTeamOpen(!teamOpen)} aria-expanded={teamOpen} className="flex min-h-12 w-full items-center gap-2 px-3 text-left text-[14.5px] font-semibold">
              Im Team<span className="tnum font-normal text-muted">{tour.team.length} offen</span><Icon name="chevron-right" size={16} className={cx("ml-auto text-muted transition-transform duration-[200ms]", teamOpen && "rotate-90")} />
            </button>
          </h2>
          {teamOpen && <ul className="border-b border-line">{tour.team.map((it) => <TourRow key={it.key} item={it} href={hrefFor(it)} current={it.key === currentKey} />)}</ul>}
        </section>
      )}
    </>
  );
}

const lime = "inline-flex min-h-16 items-center justify-center gap-3 rounded-full bg-lime px-9 text-[18px] font-semibold text-[#0A2724] transition-colors duration-[120ms] hover:bg-lime-hover disabled:opacity-60";
const ghost = "inline-flex min-h-16 items-center justify-center gap-2 rounded-full border border-stage-line px-7 text-[16px] text-stage-text transition-colors duration-[120ms] hover:bg-stage-2";

/**
 * Die Fläche für «Jetzt» (ADR 0016): Ortsnummer, Titel gross, Gebäude kursiv, drei Fakten, eine Aktion.
 * Starten und Übernehmen gehen direkt von hier.
 */
export function Stage({ item: it, nr, total, data, detailBelow = false, plan }: { item: TourItem; nr: number; total: number; data: TodayData; /** Ab Tablet steht der Auftrag darunter; «Öffnen» entfällt. */ detailBelow?: boolean; /** Punktplan: ab 1280 px neben Fakten und Aktion, darunter über dem Titel. */ plan?: ReactNode }) {
  const { repo, me, refresh } = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const o = it.order;
  const acts = o ? availableActions(o, me) : [];
  const quick: OrderAction | null = !o ? null : acts.includes("start") ? { type: "start" } : acts.includes("assign") && me.role !== "lead" ? { type: "assign", ownerId: me.id } : null;
  const go = async () => {
    if (!o || !quick) return;
    setBusy(true); setError(null);
    const res = await repo.transition(o.id, o.version, quick, [], me);
    setBusy(false);
    if (res.ok) refresh(); else setError(res.message ?? "Nicht gespeichert.");
  };
  const path = locationPath(it.locationId, data.locations);
  const room = it.place && path.startsWith(`${it.place} · `) ? path.slice(it.place.length + 3) : null;
  const late = !!o && isOverdue(o.dueAt);
  const facts: [string, string][] = [];
  if (room) facts.push(["Ort", room]);
  if (o) {
    facts.push(["Verantwortlich", !o.ownerId ? "Nicht zugewiesen" : o.ownerId === me.id ? me.displayName : data.members.find((m) => m.id === o.ownerId)?.displayName ?? "–"]);
    facts.push(["Fällig", o.dueAt ? `${late ? "seit " : ""}${fmtDateTime(o.dueAt)}` : "Kein Termin"]);
  } else if (it.plan) {
    facts.push(["Fällig", it.meta.replace("Kontrolle · ", "").replace(/^fällig /, "")]);
    facts.push(["Prüfpunkte", String(it.plan.items.length)]);
  } else if (it.issue) facts.push(["Gemeldet", fmtWhen(it.issue.createdAt)]);
  const kind = it.kind === "plan" ? "Kontrolle" : it.kind === "issue" ? "Meldung" : it.kind === "stock" ? "Material" : o?.status === "inProgress" ? "In Arbeit" : null;
  return (
    <article className={cx("min-w-0", plan ? "grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,440px)] xl:items-end" : "flex flex-col gap-6")}>
      <p className="flex flex-wrap items-center gap-x-3 gap-y-2 text-[14.5px] text-stage-muted xl:col-span-2">
        <span className="rounded-sm bg-lime px-2.5 py-1.5 font-mono text-[13.5px] leading-none text-[#0A2724]">{it.code}</span>
        <span className="tnum">{nr === 1 ? "Jetzt · " : ""}{two(nr)} / {two(total)}{kind ? ` · ${kind}` : ""}</span>
        {it.danger && <span className="inline-flex items-center gap-1.5 font-semibold text-hazard"><Icon name="alert" size={16} />Gefahr</span>}
      </p>
      <h1 className="font-display text-[38px] font-normal leading-none tracking-[-0.035em] lg:text-[clamp(38px,4.4vw,64px)] xl:col-span-2">
        {it.title}{it.place && <> <span className="font-light italic text-stage-dim">{it.place}</span></>}
      </h1>
      <div className="flex min-w-0 flex-col gap-6">
      <dl className="flex flex-wrap gap-x-10 gap-y-3 text-[14.5px]">
        {facts.map(([k, v]) => (
          <div key={k}><dt className="text-stage-dim">{k}</dt><dd className="tnum mt-1 flex items-center gap-2 text-[16px]">{k === "Fällig" && (late || it.bad) && <LateDot />}{v}</dd></div>
        ))}
      </dl>
      <div className="flex flex-wrap gap-3">
        {quick && (
          <button type="button" onClick={() => void go()} disabled={busy} className={cx(lime, "flex-1 sm:flex-none")}>
            {busy ? "…" : quick.type === "start" ? "Starten" : "Übernehmen"}<Icon name="arrow-right" size={20} />
          </button>
        )}
        {o && !detailBelow && <Link href={it.href} className={quick ? ghost : cx(lime, "flex-1 sm:flex-none")}>{quick ? "Details" : <>Öffnen<Icon name="arrow-right" size={20} /></>}</Link>}
        {!o && <Link href={it.href} className={cx(lime, "flex-1 sm:flex-none")}>{it.kind === "plan" ? "Kontrolle starten" : it.kind === "stock" ? "Zum Lager" : "Sichten"}<Icon name="arrow-right" size={20} /></Link>}
      </div>
      {error && <p role="alert" className="text-[14.5px] font-semibold text-hazard">{error}</p>}
      </div>
      {plan && <div className="order-first max-w-[440px] xl:order-none">{plan}</div>}
    </article>
  );
}

/** Hinweis auf der Fläche: eine Zeile. Ein Tipp zeigt Details und (Leitung) «Auftrag anlegen». */
export function Hint({ alert: a, more = [], data }: { alert: WeatherAlert; more?: WeatherAlert[]; data: TodayData }) {
  const { repo, me, refresh } = useApp();
  const [open, setOpen] = useState(false);
  const title = `${a.kind === "snow" || a.kind === "frost" ? "Winterdienst" : a.title.replace(/^(Heute|Morgen|Übermorgen) /, "")} ${new Date(`${a.date}T12:00:00`).toLocaleDateString("de-CH", { day: "2-digit", month: "2-digit" })}`;
  const existing = data.orders.find((o) => o.title === title && !isTerminal(o));
  // Mit Winterdienst-Kontrolle: direkt dorthin, mit Nachweis (wann, wer, was gestreut). Sonst wie bisher ein Auftrag.
  const winterPlan = can(me.role, "control.run") ? data.plans.find((p) => p.kind === "winter" && p.active) : undefined;
  const [error, setError] = useState<string | null>(null);
  const target = data.locations.find((l) => l.type === "zone" && !l.archivedAt) ?? data.locations.find((l) => l.type === "site" && !l.archivedAt);
  const create = async () => {
    if (!target) return;
    // Fällig um 06:00 Ortszeit am betroffenen Tag (bei «heute» sofort)
    const due = a.dayIndex === 0 ? new Date() : new Date(`${a.date}T06:00:00`);
    const res = await repo.createOrder({ title, locationId: target.id, assetId: null, priority: a.severity === "danger" ? "critical" : "high", ownerId: null, dueAt: due.toISOString() }, me);
    if (res.ok) refresh(); else setError(res.message ?? "Nicht angelegt.");
  };
  const danger = a.severity === "danger";
  return (
    <div className="text-[14.5px] text-stage-muted">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex min-h-11 w-full items-center gap-3 text-left">
        <span className={cx("h-2 w-2 shrink-0 rounded-full", danger ? "bg-hazard" : "bg-mint")} aria-hidden />
        <span className="min-w-0 flex-1 truncate"><span className="text-stage-text">{a.title}</span> · {existing ? "Auftrag angelegt" : a.suggestion}{more.length ? ` · +${more.length}` : ""}</span>
        <Icon name="chevron-right" size={16} className={cx("shrink-0 transition-transform duration-[200ms]", open && "rotate-90")} />
      </button>
      {open && (
        <div className="pb-3 pl-5">
          <p>{a.detail}. {a.suggestion}.</p>
          {(a.kind === "snow" || a.kind === "frost") && winterPlan ? (
            <Link href={`/kontrollen/durchfuehren?id=${winterPlan.id}`} className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-full bg-lime px-4 font-semibold text-[#0A2724]">
              Winterdienst starten<Icon name="arrow-right" size={16} />
            </Link>
          ) : existing ? (
            <Link href={`/auftraege/detail?id=${existing.id}`} className="mt-2 inline-flex min-h-11 items-center gap-1.5 font-semibold text-stage-text underline underline-offset-4">Zum Auftrag<Icon name="arrow-right" size={16} /></Link>
          ) : can(me.role, "issue.triage") && target ? (
            <button type="button" onClick={() => void create()} className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-full border border-stage-line px-4 font-semibold text-stage-text hover:bg-stage-2">
              <Icon name="work-order" size={20} />Auftrag «{title}» anlegen
            </button>
          ) : null}
          {error && <p role="alert" className="mt-2 font-semibold text-hazard">{error}</p>}
          {more.length > 0 && (
            <ul className="mt-3 border-t border-stage-line pt-2">
              {more.map((m) => (
                <li key={`${m.kind}-${m.date}`} className="py-1.5"><span className="text-stage-text">{m.title}</span> · {m.suggestion}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
