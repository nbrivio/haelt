import type { Asset, Location, WorkOrder } from "@a-real/domain";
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

export type Tone = "danger" | "warning" | "ok" | "open";
export const toneOf = (s: ElementStatus): Tone => (s.critical ? "danger" : s.overdue ? "warning" : s.open ? "open" : "ok");
