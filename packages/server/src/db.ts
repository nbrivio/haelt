import { fromRow, TABLES, toRow, type EntityKind, type EntityMap, type Store, type Write } from "@a-real/domain";

/**
 * Das Nötigste von postgres.js (Server-Funktion: npm:postgres, Tests: postgres aus node_modules).
 * Abfragen nur mit Parametern; Tabellen- und Spaltennamen stammen aus festen Listen, nie aus der Anfrage.
 */
export interface Sql {
  unsafe(query: string, params?: unknown[]): Promise<Record<string, unknown>[] & { count?: number }>;
  begin<T>(fn: (tx: Sql) => Promise<T>): Promise<T>;
}

/** Fehler, der eine Operation ablehnt (fachlich), im Gegensatz zu einem Ausfall (nochmals versuchen). */
export class Rejected extends Error {
  constructor(readonly code: string, message?: string) { super(message ?? code); }
}

interface Column { name: string; type: string; array: boolean; json: boolean }
const columnCache = new Map<string, Column[]>();

async function columns(sql: Sql, table: string): Promise<Column[]> {
  const hit = columnCache.get(table);
  if (hit) return hit;
  const rows = await sql.unsafe(
    `select a.attname as name, format_type(a.atttypid, a.atttypmod) as type, t.typcategory as cat
       from pg_attribute a join pg_type t on t.oid = a.atttypid
      where a.attrelid = ('public.' || $1)::regclass and a.attnum > 0 and not a.attisdropped`, [table]);
  const cols = rows.map((r) => ({ name: String(r.name), type: String(r.type), array: r.cat === "A", json: String(r.type) === "jsonb" }));
  columnCache.set(table, cols);
  return cols;
}

/** Postgres-Arrayliteral für text[]-Spalten (Kennungen, Adressen, Rufnamen). */
export function pgArray(list: unknown[]): string {
  return `{${list.map((v) => `"${String(v).replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`).join(",")}}`;
}

function param(col: Column, value: unknown): unknown {
  if (value === null || value === undefined) return null;
  // jsonb: postgres.js serialisiert selbst (sonst doppelt als Zeichenkette).
  if (col.json) return value;
  if (col.array) return pgArray(value as unknown[]);
  return value;
}

/** Lesen innerhalb einer Transaktion, immer auf den Mandanten beschränkt. */
export class PgStore implements Store {
  constructor(private sql: Sql, readonly orgId: string) {}

  async get<K extends EntityKind>(kind: K, id: string): Promise<EntityMap[K] | undefined> {
    const table = TABLES[kind];
    const rows = kind === "org"
      ? await this.sql.unsafe(`select * from public.organizations where id = $1`, [id])
      : await this.sql.unsafe(`select * from public.${table} where org_id = $1 and id = $2`, [this.orgId, id]);
    return rows[0] ? fromRow(kind, rows[0]) : undefined;
  }

  async find<K extends EntityKind>(kind: K, field?: keyof EntityMap[K] & string, value?: unknown): Promise<EntityMap[K][]> {
    const table = TABLES[kind];
    if (kind === "org") return (await this.sql.unsafe(`select * from public.organizations where id = $1`, [this.orgId])).map((r) => fromRow(kind, r));
    if (field === undefined) return (await this.sql.unsafe(`select * from public.${table} where org_id = $1`, [this.orgId])).map((r) => fromRow(kind, r));
    const col = field.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
    const known = await columns(this.sql, table);
    if (!known.some((c) => c.name === col)) throw new Error(`Unbekanntes Feld ${field}`);
    return (await this.sql.unsafe(`select * from public.${table} where org_id = $1 and ${col} = $2`, [this.orgId, value])).map((r) => fromRow(kind, r));
  }

  async nextAssetNumber(): Promise<number> {
    // Sperre pro Mandant bis zum Ende der Transaktion: zwei Geräte bekommen nie dieselbe Nummer.
    await this.sql.unsafe(`select pg_advisory_xact_lock(hashtext('asset-tag:' || $1))`, [this.orgId]);
    const rows = await this.sql.unsafe(
      `select coalesce(max(substring(asset_tag from 5)::int), 0) + 1 as n from public.assets where org_id = $1 and asset_tag ~ '^INV-\\d{1,9}$'`, [this.orgId]);
    return Number(rows[0]?.n ?? 1);
  }
}

/** Schreibt die Änderungen eines Befehls. Version und Mandant werden in SQL geprüft (Konflikt statt Überschreiben). */
export async function applyWrites(sql: Sql, orgId: string, writes: Write[]): Promise<void> {
  for (const w of writes) {
    const table = TABLES[w.kind];
    const cols = await columns(sql, table);
    const row = toRow(w.kind, w.entity);
    if (w.kind !== "org") row.org_id = orgId; // nie aus dem Befehl
    // Zeitstempel: angelegt = Zeit vom Gerät; geändert = Server (Trigger).
    delete row.updated_at;
    const entries = cols.filter((c) => c.name in row && c.name !== "updated_at");
    if (w.prev === null) {
      const names = entries.map((c) => c.name);
      const values = entries.map((c, i) => `$${i + 1}::${c.type}`);
      await sql.unsafe(`insert into public.${table} (${names.join(", ")}) values (${values.join(", ")})`, entries.map((c) => param(c, row[c.name])));
    } else {
      const set = entries.filter((c) => !["id", "org_id", "created_at"].includes(c.name));
      const assignments = set.map((c, i) => `${c.name} = $${i + 1}::${c.type}`);
      const n = set.length;
      const where = w.kind === "org" ? `id = $${n + 1} and version = $${n + 2}` : `id = $${n + 1} and version = $${n + 2} and org_id = $${n + 3}`;
      const params = [...set.map((c) => param(c, row[c.name])), w.entity.id, w.prev, ...(w.kind === "org" ? [] : [orgId])];
      const res = await sql.unsafe(`update public.${table} set ${assignments.join(", ")} where ${where} returning id`, params);
      if (res.length !== 1) throw new Rejected("conflict", "Inzwischen geändert");
    }
  }
}
