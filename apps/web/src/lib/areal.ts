import type { Asset, Location, WorkOrder } from "@a-real/domain";
import { composePlan, demoPlan, rect, type SchematicPlan, type SchematicShape } from "@a-real/data";
import { isOverdue } from "./format";

export interface ElementStatus { open: number; critical: number; overdue: number; review: number }
export interface ArealElement {
  id: string; code: string; name: string; type: "building" | "zone";
  status: ElementStatus; assets: number; rooms: number; location: Location;
}

const terminal = (o: WorkOrder) => o.status === "completed" || o.status === "cancelled";

/** Gebäude und Aussenzonen eines Areals mit dem Stand ihrer Unterorte. */
export function arealElements(siteId: string, locations: Location[], orders: WorkOrder[], assets: Asset[]): ArealElement[] {
  const kids = (id: string) => locations.filter((l) => l.parentId === id && !l.archivedAt);
  const subtree = (id: string): string[] => [id, ...kids(id).flatMap((k) => subtree(k.id))];
  return kids(siteId)
    .filter((l): l is Location & { type: "building" | "zone" } => l.type === "building" || l.type === "zone")
    .sort((a, b) => a.code.localeCompare(b.code, "de-CH", { numeric: true }))
    .map((l) => {
      const ids = new Set(subtree(l.id));
      const open = orders.filter((o) => ids.has(o.locationId) && !terminal(o));
      return {
        id: l.id, code: l.code, name: l.name, type: l.type, location: l,
        status: { open: open.length, critical: open.filter((o) => o.priority === "critical").length, overdue: open.filter((o) => isOverdue(o.dueAt)).length, review: open.filter((o) => o.status === "review").length },
        assets: assets.filter((a) => ids.has(a.locationId)).length,
        rooms: subtree(l.id).length - 1,
      };
    });
}

/**
 * Zähler am Plan wie in «Aufgaben» (Audit 1.18, Nr. 9): Aufträge, fällige wiederkehrende Arbeit und Nachbestellen pro Gebäude.
 * Meldungen zählen nicht, sie stehen eigens unter «Neu gemeldet». Start und Areal zeigen damit dieselben Zahlen.
 */
export function withOpenCounts<E extends ArealElement>(elements: E[], entries: { topId: string | null; kind: string; danger: boolean; group: string }[]): E[] {
  return elements.map((e) => {
    const here = entries.filter((x) => x.topId === e.id && x.kind !== "issue");
    return { ...e, status: { ...e.status, open: here.length, critical: here.filter((x) => x.danger).length, overdue: here.filter((x) => x.group === "overdue").length } };
  });
}

export type Tone = "danger" | "warning" | "ok" | "open";
export const toneOf = (s: ElementStatus): Tone => (s.critical ? "danger" : s.overdue ? "warning" : s.open ? "open" : "ok");

/**
 * Plan für Bühne und Plan (ADR 0028): die Demo zeichnet ihr Luftbild-Schema, ein eingerichtetes Areal
 * stellt seine Orte nach Koordinaten auf (Nord oben). Weit entfernte Gruppen rücken per Planbruch heran.
 */
export function arealPlan(elements: ArealElement[]): { plan: SchematicPlan; schematic: boolean } | null {
  const ids = new Set(elements.map((e) => e.id));
  if (Object.entries(demoPlan.shapes).some(([k, s]) => ids.has(s.of ?? k))) return { plan: demoPlan, schematic: true };
  const pts = elements.filter((e) => e.location.point);
  if (!pts.length) return null;
  const lat0 = pts.reduce((s, e) => s + e.location.point!.lat, 0) / pts.length;
  const shapes: Record<string, SchematicShape> = {};
  for (const e of pts) {
    const x = e.location.point!.lon * 111320 * Math.cos((lat0 * Math.PI) / 180), y = -e.location.point!.lat * 110540;
    shapes[e.id] = e.type === "zone"
      ? { poly: rect(x - 8, y - 8, 16, 16), h: 0, surface: "plaza" }
      : { poly: rect(x - 9, y - 6, 18, 12), h: 10, floors: 3, roof: "flat" };
  }
  return { plan: composePlan({ shapes, decor: { trees: [], paths: [], benches: [] }, north: 0 }), schematic: true };
}
