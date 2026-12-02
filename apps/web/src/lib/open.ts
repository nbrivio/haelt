import {
  availableActions, can, minutesLabel, stockState,
  type Contact, type ControlPlan, type Issue, type Location, type Member, type StockItem, type WorkOrder,
} from "@a-real/domain";
import { fmtWhen, locationCode } from "./format";

const isTerminal = (o: Pick<WorkOrder, "status">) => o.status === "completed" || o.status === "cancelled";

/**
 * «Offen» (ADR 0025): was ansteht, in einer Liste. Reihenfolge und Weg bestimmt der Hauswart;
 * a—real gruppiert nur nach Zeit und hebt hervor, was nicht warten darf.
 */
export type OpenGroup = "now" | "new" | "overdue" | "today" | "week" | "later";
export const groupLabel: Record<OpenGroup, string> = {
  now: "Sofort", new: "Neu gemeldet", overdue: "Überfällig", today: "Heute", week: "Diese Woche", later: "Später und ohne Termin",
};
export const GROUPS: OpenGroup[] = ["now", "new", "overdue", "today", "week", "later"];

/** «Erledigt» in einem Tipp, wo es keinen Nachweis braucht; sonst öffnen. */
export type Quick = { kind: "order"; steps: ("assign" | "start" | "complete")[] } | { kind: "plan" } | null;

export interface OpenEntry {
  key: string; kind: "order" | "plan" | "issue" | "stock"; id: string; title: string;
  locationId: string; code: string; topId: string | null; place: string;
  due: string | null; group: OpenGroup; sort: number;
  /** Kurz: «seit 24.11.», «heute 06:30», «Do 4.12.» */
  when: string | null; late: boolean; danger: boolean;
  meta: string[]; mine: boolean;
  /** Niemandem zugewiesen: jede Person im Team kann es nehmen (für «Start»). */
  free?: boolean; href: string; quick: Quick; action: string;
}

export interface OpenData { orders: WorkOrder[]; issues: Issue[]; plans: ControlPlan[]; locations: Location[]; members: Member[]; contacts?: Contact[]; stock?: StockItem[] }

const dayStart = (d: Date) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString("de-CH", { hour: "2-digit", minute: "2-digit" });
const fmtDay = (iso: string) => new Date(iso).toLocaleDateString("de-CH", { weekday: "short", day: "numeric", month: "numeric" });

export function buildOpen(data: OpenData, me: Member, now = new Date()): OpenEntry[] {
  const seeAll = can(me.role, "order.viewAll");
  const lead = can(me.role, "issue.triage");
  const today = dayStart(now);
  const tomorrow = new Date(today); tomorrow.setDate(today.getDate() + 1);
  const weekEnd = new Date(today); weekEnd.setDate(today.getDate() + ((7 - today.getDay()) % 7) + 1); // nach Sonntag
  const horizon = new Date(today); horizon.setDate(today.getDate() + 21);
  const byId = new Map(data.locations.map((l) => [l.id, l]));
  const top = (id: string) => { let l = byId.get(id); while (l?.parentId && byId.get(l.parentId)?.type !== "site") l = byId.get(l.parentId); return l; };
  const name = (id: string | null | undefined) => (id ? (id === me.id ? "ich" : data.members.find((m) => m.id === id)?.displayName ?? null) : null);
  const timeGroup = (due: string | null): OpenGroup => {
    if (!due) return "later";
    const d = new Date(due);
    if (d < today) return "overdue";
    if (d < tomorrow) return "today";
    return d < weekEnd ? "week" : "later";
  };
  const when = (due: string | null) => {
    if (!due) return null;
    const d = new Date(due);
    if (d < today) return `seit ${d.toLocaleDateString("de-CH", { day: "numeric", month: "numeric" })}`;
    if (d < tomorrow) return d.getHours() === 0 && d.getMinutes() === 0 ? "heute" : `heute ${fmtTime(due)}`;
    return d < weekEnd ? `${fmtDay(due)} ${fmtTime(due)}` : fmtDay(due);
  };
  const base = (locationId: string) => { const t = top(locationId); return { locationId, code: locationCode(locationId, data.locations), topId: t?.id ?? null, place: t?.name ?? "" }; };
  const out: OpenEntry[] = [];

  // Aufträge
  for (const o of data.orders) {
    if (isTerminal(o) || (!seeAll && o.ownerId !== me.id)) continue;
    const waiting = o.status === "blocked" && !!o.waitUntil && new Date(o.waitUntil) > now;
    const ask = o.status === "blocked" && !!o.waitUntil && new Date(o.waitUntil) <= now;
    const danger = o.priority === "critical";
    const firm = o.waitContactId ? data.contacts?.find((c) => c.id === o.waitContactId)?.name : null;
    let group: OpenGroup = danger ? "now" : o.status === "inProgress" || ask ? "today" : waiting ? "later" : timeGroup(o.dueAt);
    if (o.status === "review" && lead) group = group === "later" ? "today" : group;
    const actions = availableActions(o, me);
    let quick: Quick = null;
    if (!danger) {
      const self = { ...o, ownerId: o.ownerId ?? me.id, status: o.ownerId ? o.status : "assigned" as const };
      if (actions.includes("complete")) quick = { kind: "order", steps: ["complete"] };
      else if (o.ownerId === me.id && actions.includes("start") && availableActions({ ...o, status: "inProgress" }, me).includes("complete")) quick = { kind: "order", steps: ["start", "complete"] };
      else if (!o.ownerId && actions.includes("assign") && availableActions({ ...self, status: "inProgress" }, me).includes("complete")) quick = { kind: "order", steps: ["assign", "start", "complete"] };
    }
    const status = ask ? `${firm ?? "Firma"} nachfragen` : waiting ? `wartet auf ${firm ?? "Firma"} bis ${fmtWhen(o.waitUntil!)}` : o.status === "inProgress" ? "in Arbeit" : o.status === "review" ? "zur Prüfung" : o.status === "blocked" ? "blockiert" : null;
    out.push({
      key: `o-${o.id}`, kind: "order", id: o.id, title: o.title, ...base(o.locationId), due: o.dueAt, group,
      sort: (danger ? 0 : 1e13) + (o.dueAt ? new Date(o.dueAt).getTime() : 9e12),
      when: when(o.dueAt), late: !!o.dueAt && new Date(o.dueAt) < now && !waiting, danger,
      meta: [danger ? "Gefahr" : o.priority === "high" ? "dringend" : null, status, name(o.ownerId) ?? "nicht zugewiesen"].filter((x): x is string => !!x),
      mine: o.ownerId === me.id, free: !o.ownerId, href: `/auftraege/detail?id=${o.id}`, quick, action: quick ? "Erledigt" : "Öffnen",
    });
  }

  // Wiederkehrende Arbeit und Kontrollen
  if (can(me.role, "control.run")) {
    for (const p of data.plans) {
      if (!p.active || (p.pausedUntil && new Date(p.pausedUntil) > now)) continue;
      const due = new Date(p.nextDueAt);
      if (due > horizon) continue;
      const checklist = p.items.length > 0;
      out.push({
        key: `k-${p.id}`, kind: "plan", id: p.id, title: p.name, ...base(p.locationId), due: p.nextDueAt, group: timeGroup(p.nextDueAt),
        sort: 1e13 + due.getTime(), when: when(p.nextDueAt), late: due < now && due < today, danger: false,
        meta: [checklist ? `Kontrolle · ${p.items.length} Punkte` : "wiederkehrend", p.estimateMinutes ? `≈ ${minutesLabel(p.estimateMinutes)}` : null, name(p.ownerId) ?? "Team"].filter((x): x is string => !!x),
        mine: p.ownerId === me.id, free: !p.ownerId, href: checklist ? `/kontrollen/durchfuehren?id=${p.id}` : `/wiederkehrend/detail?id=${p.id}`,
        quick: checklist ? null : { kind: "plan" }, action: checklist ? "Abhaken" : "Erledigt",
      });
    }
  }

  // Meldungen (Leitung)
  if (lead) {
    for (const i of data.issues) {
      if (i.status !== "new") continue;
      out.push({
        key: `m-${i.id}`, kind: "issue", id: i.id, title: i.description, ...base(i.locationId), due: i.createdAt, group: i.hazard ? "now" : "new",
        sort: new Date(i.createdAt).getTime(), when: fmtWhen(i.createdAt), late: false, danger: i.hazard,
        meta: [i.reporterId === "extern" ? `von aussen${i.reporterContact ? ` · ${i.reporterContact}` : ""}` : name(i.reporterId) ?? "Meldung"],
        mine: false, href: `/auftraege?f=eingang&m=${i.id}`, quick: null, action: "Sichten",
      });
    }
  }

  // Material unter Mindestbestand: eine Zeile
  const low = can(me.role, "stock.edit") ? (data.stock ?? []).filter((s) => !s.archivedAt && stockState(s) !== "ok") : [];
  if (low.length) {
    out.push({
      key: "s-nachbestellen", kind: "stock", id: "nachbestellen", title: "Nachbestellen", ...base(low[0]!.locationId), due: null, group: "week", sort: 2e13,
      when: null, late: false, danger: false, meta: [low.map((s) => s.name).slice(0, 3).join(", ") + (low.length > 3 ? ` und ${low.length - 3} weitere` : "")],
      mine: true, href: "/lager", quick: null, action: "Lager",
    });
  }
  return out.sort((a, b) => GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group) || a.sort - b.sort);
}
