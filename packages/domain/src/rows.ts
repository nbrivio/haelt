import type { EntityKind, EntityMap } from "./engine";

/**
 * Abbildung Eintrag ↔ Tabellenzeile (Supabase). Gleiche Regeln auf dem Server (Schreiben) und auf dem Gerät (Lesen).
 * Grundsatz: Feldnamen camelCase ↔ snake_case; Ausnahmen stehen hier ausdrücklich.
 */
export const TABLES: Record<EntityKind, string> = {
  org: "organizations", member: "members", location: "locations", asset: "assets", assetEvent: "asset_events", issue: "issues",
  order: "work_orders", orderEvent: "order_events", attachment: "attachments", controlPlan: "control_plans", controlRun: "control_runs",
  contact: "contacts", stockItem: "stock_items", stockMovement: "stock_movements", absence: "absences", event: "events",
};

/** Reihenfolge beim Lesen: was andere braucht, zuerst. */
export const PULL_ORDER: EntityKind[] = ["org", "member", "location", "contact", "asset", "attachment", "issue", "order", "orderEvent", "assetEvent", "controlPlan", "controlRun", "stockItem", "stockMovement", "absence", "event"];

const NUMERIC = new Set(["quantity", "minQuantity", "delta", "quantityAfter", "size", "version", "intervalDays", "acquiredYear", "lifespanYears", "estimateMinutes", "minutes"]);
const TIMES = new Set(["waitUntil"]);

const snake = (k: string) => k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
const camel = (k: string) => k.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : typeof v === "string" ? new Date(v).toISOString() : v);

export function toRow<K extends EntityKind>(kind: K, entity: EntityMap[K]): Record<string, unknown> {
  const row: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(entity as Record<string, unknown>)) {
    if (v === undefined) continue;
    if (kind === "location" && k === "point") {
      const p = v as { lat: number; lon: number } | null;
      row.lat = p?.lat ?? null; row.lon = p?.lon ?? null;
      continue;
    }
    if (kind === "attachment" && k === "size") { row.size_bytes = v; continue; }
    if (kind === "org" && k === "orgId") continue;
    row[snake(k)] = v;
  }
  if (kind === "attachment") row.storage_path = `${(entity as EntityMap["attachment"]).orgId}/${entity.id}`;
  return row;
}

export function fromRow<K extends EntityKind>(kind: K, row: Record<string, unknown>): EntityMap[K] {
  const e: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) {
    if (kind === "location" && (k === "lat" || k === "lon")) continue;
    if (kind === "attachment" && k === "storage_path") continue;
    if (kind === "attachment" && k === "size_bytes") { e.size = Number(v); continue; }
    const c = camel(k);
    if (v === null) { e[c] = null; continue; }
    if ((c.endsWith("At") || TIMES.has(c)) && c !== "lat") { e[c] = iso(v); continue; }
    e[c] = NUMERIC.has(c) ? Number(v) : v;
  }
  if (kind === "location") e.point = row.lat === null || row.lat === undefined ? null : { lat: Number(row.lat), lon: Number(row.lon) };
  if (kind === "attachment") e.version ??= 0;
  return e as EntityMap[K];
}
