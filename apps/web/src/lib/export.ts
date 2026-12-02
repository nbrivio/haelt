import {
  conditionLabel, minutesLabel, occurrences, priorityLabel, scheduleLabel, statusLabel,
  type Asset, type ControlPlan, type ControlRun, type Location, type Member, type OrderEvent, type TaskStatus, type WorkOrder,
} from "@a-real/domain";
import { locationCode, locationPath } from "./format";
import type { Cell, Sheet } from "./xlsx";

/**
 * Exporte (ADR 0027): jede Liste als Tabelle, aus den Daten auf dem Gerät. Dieselbe Tabelle wird Excel, CSV oder
 * Druckansicht (PDF über den Druckdialog). Nichts geht an einen Server.
 */
export type ReportKey = "auftraege" | "erledigt" | "jahresplan" | "kontrollen" | "zaehler" | "inventar";
export interface ExportData {
  orders: WorkOrder[]; events: OrderEvent[]; plans: ControlPlan[]; runs: ControlRun[];
  locations: Location[]; members: Member[]; assets: Asset[];
}
export interface ExportFilter { from: Date; to: Date; place: string | null; person: string | null; status: "all" | "open" | "done" }
export interface Report { key: ReportKey; title: string; sheet: Sheet; /** Gruppen für die Druckansicht (Kontrollen pro Durchgang). */ groups?: { title: string; meta: string; rows: Cell[][] }[] }

const OPEN: TaskStatus[] = ["open", "assigned", "inProgress", "blocked", "review"];
const resultLabel = { ok: "In Ordnung", defect: "Mangel", na: "Trifft nicht zu", open: "Nicht geprüft" } as const;

function scope(d: ExportData, f: ExportFilter) {
  const byId = new Map(d.locations.map((l) => [l.id, l]));
  const inPlace = (locationId: string) => {
    if (!f.place) return true;
    for (let l = byId.get(locationId); l; l = l.parentId ? byId.get(l.parentId) : undefined) if (l.id === f.place) return true;
    return false;
  };
  const inRange = (iso: string | null | undefined) => !!iso && new Date(iso) >= f.from && new Date(iso) < f.to;
  const name = (id: string | null | undefined) => (id ? d.members.find((m) => m.id === id)?.displayName ?? (id === "extern" ? "Von aussen" : id) : "");
  const code = (id: string) => locationCode(id, d.locations);
  const path = (id: string) => locationPath(id, d.locations);
  const origin = typeof location !== "undefined" ? location.origin : "";
  const completedAt = new Map<string, string>();
  for (const e of d.events) if (e.toStatus === "completed" && (!completedAt.has(e.orderId) || e.createdAt > completedAt.get(e.orderId)!)) completedAt.set(e.orderId, e.createdAt);
  return { inPlace, inRange, name, code, path, origin, completedAt };
}
const date = (iso: string | null | undefined) => (iso ? new Date(iso) : null);

export function buildReport(key: ReportKey, d: ExportData, f: ExportFilter): Report {
  const s = scope(d, f);
  const link = (id: string) => ({ text: "Öffnen", href: `${s.origin}/auftraege/detail/?id=${id}` });

  if (key === "auftraege") {
    const rows = d.orders
      .filter((o) => s.inPlace(o.locationId) && (!f.person || o.ownerId === f.person))
      .filter((o) => (f.status === "open" ? OPEN.includes(o.status) : f.status === "done" ? o.status === "completed" : true))
      .filter((o) => s.inRange(o.createdAt) || s.inRange(o.dueAt) || s.inRange(s.completedAt.get(o.id)) || (f.status !== "done" && OPEN.includes(o.status) && new Date(o.createdAt) < f.to))
      .sort((a, b) => (a.dueAt ?? a.createdAt).localeCompare(b.dueAt ?? b.createdAt))
      .map((o): Cell[] => [o.title, s.code(o.locationId), s.path(o.locationId), statusLabel[o.status], priorityLabel[o.priority], s.name(o.ownerId) || "nicht zugewiesen",
        date(o.createdAt), date(o.dueAt), date(s.completedAt.get(o.id)), o.completionSummary ?? o.blockedReason ?? o.cancelReason ?? "", o.evidencePhotoIds.length || null, link(o.id)]);
    return { key, title: "Aufträge", sheet: { name: "Aufträge", rows, columns: [
      { label: "Auftrag", width: 36 }, { label: "Ort", width: 10 }, { label: "Ort ausgeschrieben", width: 32 }, { label: "Status", width: 14 }, { label: "Priorität", width: 10 },
      { label: "Zuständig", width: 18 }, { label: "Angelegt", format: "datetime", width: 16 }, { label: "Fällig", format: "datetime", width: 16 }, { label: "Abgeschlossen", format: "datetime", width: 16 },
      { label: "Ergebnis oder Grund", width: 36 }, { label: "Fotos", format: "number", width: 8 }, { label: "Link", width: 10 },
    ] } };
  }

  if (key === "erledigt") {
    type Row = { at: string; cells: Cell[] };
    const out: Row[] = [];
    for (const o of d.orders) {
      const at = s.completedAt.get(o.id);
      if (o.status !== "completed" || !at || !s.inRange(at) || !s.inPlace(o.locationId)) continue;
      const by = d.events.filter((e) => e.orderId === o.id && e.toStatus === "completed").at(-1)?.actorId ?? o.ownerId;
      if (f.person && by !== f.person) continue;
      out.push({ at, cells: [new Date(at), o.title, "Auftrag", s.code(o.locationId), s.path(o.locationId), s.name(by), null, o.completionSummary ?? "", o.evidencePhotoIds.length || null, link(o.id)] });
    }
    for (const r of d.runs) {
      if (!s.inRange(r.finishedAt) || !s.inPlace(r.locationId) || (f.person && r.actorId !== f.person)) continue;
      const p = d.plans.find((x) => x.id === r.planId);
      const defects = r.results.filter((x) => x.result === "defect").length;
      const photos = r.results.reduce((n, x) => n + x.photoIds.length, 0);
      const note = [r.note, r.results.length ? (defects ? `${defects} ${defects === 1 ? "Mangel" : "Mängel"}` : "ohne Mangel") : null].filter(Boolean).join(" · ");
      out.push({ at: r.finishedAt, cells: [new Date(r.finishedAt), p?.name ?? "Arbeit", p?.items.length ? "Kontrolle" : "Wiederkehrend", s.code(r.locationId), s.path(r.locationId), s.name(r.actorId), r.minutes ?? null, note, photos || null, null] });
    }
    out.sort((a, b) => a.at.localeCompare(b.at));
    const minutes = out.reduce((n, r) => n + (typeof r.cells[6] === "number" ? r.cells[6] : 0), 0);
    return { key, title: "Erledigte Arbeiten", sheet: { name: "Erledigt", rows: out.map((r) => r.cells), columns: [
      { label: "Erledigt am", format: "datetime", width: 16 }, { label: "Was", width: 34 }, { label: "Art", width: 14 }, { label: "Ort", width: 10 }, { label: "Ort ausgeschrieben", width: 30 },
      { label: "Person", width: 18 }, { label: "Aufwand (min)", format: "number", width: 12 }, { label: "Ergebnis", width: 36 }, { label: "Fotos", format: "number", width: 8 }, { label: "Link", width: 10 },
    ], totals: ["Total", `${out.length} Arbeiten`, null, null, null, null, minutes || null, minutes ? minutesLabel(minutes) : null, null, null] } };
  }

  if (key === "jahresplan") {
    const start = new Date(f.from.getFullYear(), f.from.getMonth(), 1);
    const months = Array.from({ length: 12 }, (_, i) => new Date(start.getFullYear(), start.getMonth() + i, 1));
    const end = new Date(start.getFullYear(), start.getMonth() + 12, 1);
    const plans = d.plans.filter((p) => p.active && s.inPlace(p.locationId) && (!f.person || p.ownerId === f.person)).sort((a, b) => a.name.localeCompare(b.name, "de"));
    const rows = plans.map((p): Cell[] => {
      const dates = occurrences(p, start, end);
      const counts = months.map((m) => dates.filter((x) => x.getFullYear() === m.getFullYear() && x.getMonth() === m.getMonth()).length || null);
      const hours = p.estimateMinutes ? Math.round((dates.length * p.estimateMinutes) / 6) / 10 : null;
      return [p.name, s.code(p.locationId), scheduleLabel(p.schedule, p.intervalDays), p.ownerId ? s.name(p.ownerId) : "Team", p.estimateMinutes ?? null, ...counts, dates.length, hours];
    });
    const monthMinutes = months.map((_, i) => plans.reduce((n, p, j) => n + ((rows[j]![5 + i] as number | null) ?? 0) * (p.estimateMinutes ?? 0), 0));
    const fmt = new Intl.DateTimeFormat("de-CH", { month: "short", year: "2-digit" });
    return { key, title: "Jahresplan", sheet: { name: "Jahresplan", rows, columns: [
      { label: "Arbeit", width: 30 }, { label: "Ort", width: 10 }, { label: "Rhythmus", width: 22 }, { label: "Wer", width: 16 }, { label: "Aufwand pro Mal (min)", format: "number", width: 12 },
      ...months.map((m) => ({ label: fmt.format(m), format: "number" as const, width: 7 })), { label: "Termine", format: "number", width: 9 }, { label: "Stunden", format: "number", width: 9 },
    ], totals: ["Stunden pro Monat", null, null, null, null, ...monthMinutes.map((m) => (m ? Math.round(m / 6) / 10 : null)), rows.reduce((n, r) => n + ((r[17] as number) ?? 0), 0), Math.round(monthMinutes.reduce((a, b) => a + b, 0) / 6) / 10] } };
  }

  if (key === "kontrollen" || key === "zaehler") {
    const runs = d.runs
      .filter((r) => s.inRange(r.finishedAt) && s.inPlace(r.locationId) && (!f.person || r.actorId === f.person))
      .map((r) => ({ r, p: d.plans.find((x) => x.id === r.planId) }))
      .filter(({ r, p }) => p && r.results.length > 0 && (key === "kontrollen" || p.items.some((i) => i.type === "number")))
      .sort((a, b) => a.r.finishedAt.localeCompare(b.r.finishedAt));
    const rows: Cell[][] = []; const groups: NonNullable<Report["groups"]> = [];
    for (const { r, p } of runs) {
      const items = p!.items.filter((i) => key === "kontrollen" || i.type === "number");
      const g: Cell[][] = items.map((i) => {
        const x = r.results.find((y) => y.itemId === i.id);
        const res = x ? resultLabel[x.result] : resultLabel.open;
        return key === "zaehler"
          ? [new Date(r.finishedAt), p!.name, s.code(r.locationId), i.text, x?.value ?? null, i.unit ?? "", x?.result === "ok" ? "" : res, s.name(r.actorId)]
          : [new Date(r.finishedAt), p!.name, s.code(r.locationId), s.path(r.locationId), s.name(r.actorId), i.text, res, x?.value ?? null, i.unit ?? "", x?.note ?? "", x?.photoIds.length || null];
      });
      rows.push(...g);
      const defects = r.results.filter((x) => x.result === "defect").length;
      groups.push({ title: p!.name, meta: [new Date(r.finishedAt).toLocaleString("de-CH", { dateStyle: "medium", timeStyle: "short" }), s.path(r.locationId), s.name(r.actorId), defects ? `${defects} ${defects === 1 ? "Mangel" : "Mängel"}` : "ohne Mangel", r.note].filter(Boolean).join(" · "), rows: g });
    }
    if (key === "zaehler") return { key, title: "Zählerstände", groups, sheet: { name: "Zählerstände", rows, columns: [
      { label: "Abgelesen am", format: "datetime", width: 16 }, { label: "Plan", width: 22 }, { label: "Ort", width: 10 }, { label: "Zähler", width: 30 }, { label: "Stand", format: "number", width: 14 },
      { label: "Einheit", width: 8 }, { label: "Hinweis", width: 18 }, { label: "Person", width: 18 },
    ] } };
    return { key, title: "Kontrollen", groups, sheet: { name: "Kontrollen", rows, columns: [
      { label: "Durchgeführt am", format: "datetime", width: 16 }, { label: "Kontrolle", width: 26 }, { label: "Ort", width: 10 }, { label: "Ort ausgeschrieben", width: 28 }, { label: "Person", width: 18 },
      { label: "Prüfpunkt", width: 44 }, { label: "Ergebnis", width: 14 }, { label: "Wert", format: "number", width: 10 }, { label: "Einheit", width: 8 }, { label: "Notiz", width: 32 }, { label: "Fotos", format: "number", width: 8 },
    ] } };
  }

  // Inventar: Stand heute, ohne Zeitraum
  const rows = d.assets.filter((a) => s.inPlace(a.locationId)).sort((a, b) => a.assetTag.localeCompare(b.assetTag, "de", { numeric: true }))
    .map((a): Cell[] => [a.assetTag, a.name, a.category, s.code(a.locationId), s.path(a.locationId), a.manufacturer ?? "", a.serialNumber ?? "", conditionLabel[a.condition],
      a.lifecycle === "active" ? "In Betrieb" : a.lifecycle === "outOfService" ? "Ausser Betrieb" : "Ausgemustert", date(a.assessedAt), a.acquiredYear ?? null, a.lifespanYears ?? null, a.notes ?? ""]);
  return { key, title: "Inventar", sheet: { name: "Inventar", rows, columns: [
    { label: "Inventar-Nr.", width: 12 }, { label: "Objekt", width: 30 }, { label: "Kategorie", width: 16 }, { label: "Ort", width: 10 }, { label: "Ort ausgeschrieben", width: 30 },
    { label: "Hersteller", width: 16 }, { label: "Seriennummer", width: 16 }, { label: "Zustand", width: 12 }, { label: "Status", width: 14 }, { label: "Zustand beurteilt", format: "date", width: 14 },
    { label: "Anschaffung", format: "number", width: 11 }, { label: "Nutzungsdauer (J.)", format: "number", width: 11 }, { label: "Bemerkung", width: 30 },
  ] } };
}

export const fileName = (title: string, f: ExportFilter, org: string) => {
  const p = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const last = new Date(f.to.getTime() - 1);
  const slug = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return `${slug(org)}_${slug(title)}_${p(f.from)}_bis_${p(last)}`;
};
