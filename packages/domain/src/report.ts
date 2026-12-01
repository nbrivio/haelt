import type { ControlPlan, ControlRun } from "./controls";
import type { Asset, Issue, Location, OrderEvent, TaskStatus, WorkOrder } from "./schemas";
import type { StockItem, StockMovement } from "./operations";
import { stockState } from "./operations";
import { replacement } from "./replacement";
import { EXTERNAL_MEMBER_ID } from "./schemas";

/**
 * Monat für die Leitung (Konzept 26.11., ADR 0023): Zahlen mit Nenner und Datum, jede führt zur Liste dahinter.
 * Bewusst keine Zahlen pro Person (keine Leistungsbewertung). Reine Funktion: Auswertung und Rapport rechnen gleich.
 */
export interface ReportInput {
  orders: WorkOrder[]; events: OrderEvent[]; issues: Issue[]; locations: Location[]; assets: Asset[];
  plans: ControlPlan[]; runs: ControlRun[]; stock: StockItem[]; movements: StockMovement[];
}

export interface MonthReport {
  from: string; to: string; label: string; current: boolean;
  orders: { created: number; completed: number; avgDays: number | null; openAtEnd: number; overdueAtEnd: number; critical: number };
  controls: { runs: number; withDefects: number; defects: number; byPlan: { planId: string; name: string; runs: number; defects: number }[] };
  issues: { total: number; hazards: number; external: number; byBuilding: { id: string; code: string; name: string; count: number }[] };
  winter: { runs: { id: string; at: string; actorId: string; locationId: string; open: number; salt: number | null; unit: string | null }[] };
  meters: { planId: string; itemId: string; label: string; unit: string | null; from: number | null; to: number | null; use: number | null }[];
  replacementDue: { id: string; name: string; tag: string }[];
  reorder: { id: string; name: string; quantity: number; unit: string }[];
  materialUsed: { id: string; name: string; unit: string; amount: number }[];
}

const MONTHS = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];

/** Monat «2026-12» → Beginn und Ende (Ortszeit des Geräts). */
export function monthRange(month: string): { from: Date; to: Date; label: string } {
  const m = /^(\d{4})-(\d{2})$/.exec(month);
  const y = m ? Number(m[1]) : new Date().getFullYear();
  const mo = m ? Number(m[2]) - 1 : new Date().getMonth();
  return { from: new Date(y, mo, 1), to: new Date(y, mo + 1, 1), label: `${MONTHS[mo]} ${y}` };
}
export const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

export function monthReport(input: ReportInput, month: string, now = new Date()): MonthReport {
  const { from, to, label } = monthRange(month);
  const inMonth = (iso: string) => { const t = new Date(iso); return t >= from && t < to; };
  const end = now < to ? now : to;
  const current = now >= from && now < to;

  // Aufträge: Stand am Monatsende aus dem Verlauf (letzter Schritt vor dem Ende), sonst heutiger Stand.
  const byOrder = new Map<string, OrderEvent[]>();
  for (const e of input.events) (byOrder.get(e.orderId) ?? byOrder.set(e.orderId, []).get(e.orderId)!).push(e);
  const statusAt = (o: WorkOrder): TaskStatus | null => {
    if (new Date(o.createdAt) >= end) return null;
    const evs = (byOrder.get(o.id) ?? []).filter((e) => new Date(e.createdAt) < end).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    return evs.at(-1)?.toStatus ?? o.status;
  };
  const completedIn = input.orders.map((o) => {
    const done = (byOrder.get(o.id) ?? []).filter((e) => e.toStatus === "completed" && inMonth(e.createdAt)).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    return done ? { o, at: done.createdAt } : null;
  }).filter((x): x is { o: WorkOrder; at: string } => !!x);
  const days = completedIn.map(({ o, at }) => (new Date(at).getTime() - new Date(o.createdAt).getTime()) / 86_400_000).filter((d) => d >= 0);
  const openAtEnd = input.orders.filter((o) => { const s = statusAt(o); return s !== null && s !== "completed" && s !== "cancelled"; });

  // Kontrollen
  const runs = input.runs.filter((r) => inMonth(r.finishedAt));
  const planName = (id: string) => input.plans.find((p) => p.id === id)?.name ?? "Kontrolle";
  const byPlan = new Map<string, { planId: string; name: string; runs: number; defects: number }>();
  for (const r of runs) {
    const x = byPlan.get(r.planId) ?? { planId: r.planId, name: planName(r.planId), runs: 0, defects: 0 };
    x.runs++; x.defects += r.results.filter((z) => z.result === "defect").length;
    byPlan.set(r.planId, x);
  }

  // Meldungen nach Gebäude
  const loc = new Map(input.locations.map((l) => [l.id, l]));
  const top = (id: string) => { let l = loc.get(id); while (l?.parentId && loc.get(l.parentId)?.type !== "site") l = loc.get(l.parentId); return l; };
  const issues = input.issues.filter((i) => inMonth(i.createdAt));
  const counts = new Map<string, { id: string; code: string; name: string; count: number }>();
  for (const i of issues) {
    const t = top(i.locationId);
    const k = t?.id ?? "-";
    const x = counts.get(k) ?? { id: k, code: t?.code ?? "", name: t?.name ?? "Areal", count: 0 };
    x.count++; counts.set(k, x);
  }

  // Winterdienst
  const winterPlans = input.plans.filter((p) => p.kind === "winter");
  const winter = runs.filter((r) => winterPlans.some((p) => p.id === r.planId)).map((r) => {
    const plan = winterPlans.find((p) => p.id === r.planId)!;
    const num = r.results.find((x) => plan.items.find((i) => i.id === x.itemId)?.type === "number");
    return { id: r.id, at: r.finishedAt, actorId: r.actorId, locationId: r.locationId, open: r.results.filter((x) => x.result === "defect").length,
      salt: num?.value ?? null, unit: plan.items.find((i) => i.id === num?.itemId)?.unit ?? null };
  }).sort((a, b) => a.at.localeCompare(b.at));

  // Zähler: Verbrauch = letzter Wert im Monat − letzter Wert davor (oder erster im Monat)
  const meters: MonthReport["meters"] = [];
  for (const p of input.plans.filter((x) => x.kind === "meter")) {
    const all = input.runs.filter((r) => r.planId === p.id).sort((a, b) => a.finishedAt.localeCompare(b.finishedAt));
    for (const it of p.items.filter((i) => i.type === "number")) {
      const val = (r: ControlRun) => r.results.find((x) => x.itemId === it.id)?.value ?? null;
      const before = all.filter((r) => new Date(r.finishedAt) < from && val(r) !== null).at(-1);
      const inside = all.filter((r) => inMonth(r.finishedAt) && val(r) !== null);
      const a = before ? val(before) : inside[0] ? val(inside[0]) : null;
      const b = inside.at(-1) ? val(inside.at(-1)!) : null;
      meters.push({ planId: p.id, itemId: it.id, label: it.text, unit: it.unit ?? null, from: a, to: b, use: a !== null && b !== null && b >= a && (before || inside.length > 1) ? b - a : null });
    }
  }

  // Material
  const used = new Map<string, number>();
  for (const m of input.movements) if (m.reason === "take" && inMonth(m.createdAt)) used.set(m.itemId, (used.get(m.itemId) ?? 0) - m.delta);

  return {
    from: from.toISOString(), to: to.toISOString(), label, current,
    orders: {
      created: input.orders.filter((o) => inMonth(o.createdAt)).length,
      completed: completedIn.length,
      avgDays: days.length ? Math.round((days.reduce((a, b) => a + b, 0) / days.length) * 10) / 10 : null,
      openAtEnd: openAtEnd.length,
      overdueAtEnd: openAtEnd.filter((o) => o.dueAt && new Date(o.dueAt) < end).length,
      critical: input.orders.filter((o) => o.priority === "critical" && inMonth(o.createdAt)).length,
    },
    controls: { runs: runs.length, withDefects: runs.filter((r) => r.results.some((x) => x.result === "defect")).length, defects: runs.reduce((n, r) => n + r.results.filter((x) => x.result === "defect").length, 0), byPlan: [...byPlan.values()].sort((a, b) => b.runs - a.runs) },
    issues: { total: issues.length, hazards: issues.filter((i) => i.hazard).length, external: issues.filter((i) => i.reporterId === EXTERNAL_MEMBER_ID).length, byBuilding: [...counts.values()].sort((a, b) => b.count - a.count) },
    winter: { runs: winter },
    meters,
    replacementDue: input.assets.filter((a) => a.lifecycle === "active" && replacement(a, now)?.state === "due").map((a) => ({ id: a.id, name: a.name, tag: a.assetTag })),
    reorder: input.stock.filter((i) => !i.archivedAt && stockState(i) !== "ok").map((i) => ({ id: i.id, name: i.name, quantity: i.quantity, unit: i.unit })),
    materialUsed: [...used.entries()].map(([id, amount]) => { const i = input.stock.find((s) => s.id === id); return { id, name: i?.name ?? "Material", unit: i?.unit ?? "", amount }; }).filter((x) => x.amount > 0).sort((a, b) => b.amount - a.amount),
  };
}
