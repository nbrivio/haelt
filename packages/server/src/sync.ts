import { Command, execute, fromRow, idsFor, type Member } from "@a-real/domain";
import { applyWrites, PgStore, Rejected, type Sql } from "./db";
import { corsHeaders, json } from "./http";

/**
 * Server-Funktion «sync» (ADR 0020): nimmt Operationen aus dem Postausgang eines Geräts an.
 *
 * 1. Person und Rolle aus der Anmeldung, nie aus der Anfrage.
 * 2. Jede Operation genau einmal (Idempotenzschlüssel des Geräts); eine wiederholte bekommt dieselbe Antwort.
 * 3. Ausgeführt mit derselben Logik wie auf dem Gerät (`execute`), in einer Transaktion, mit Versionsprüfung.
 * 4. Fachliche Ablehnung wird festgehalten und gemeldet; ein Ausfall heisst «später nochmals», und die
 *    folgenden Operationen warten (Reihenfolge bleibt erhalten).
 */
export interface SyncDeps {
  sql: Sql;
  /** Prüft das Zugriffstoken bei Supabase Auth und gibt die Konto-Kennung zurück. */
  verify(token: string): Promise<string | null>;
  allowedOrigins: string[];
  now?: () => Date;
}

export interface OperationIn { clientOperationId: string; at: string; command: unknown }
export interface OperationOut { clientOperationId: string; status: "applied" | "rejected" | "retry"; error?: string; message?: string }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ORG = /^[A-Za-z0-9_-]{1,64}$/;
const MAX_OPS = 50;
const MAX_BODY = 1_000_000;

export function createSyncHandler(deps: SyncDeps) {
  return async (req: Request): Promise<Response> => {
    const cors = corsHeaders(req, deps.allowedOrigins);
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (req.method !== "POST") return json({ error: "method" }, 405, cors);
    const token = /^Bearer (.+)$/.exec(req.headers.get("authorization") ?? "")?.[1];
    if (!token) return json({ error: "auth" }, 401, cors);
    const userId = await deps.verify(token).catch(() => null);
    if (!userId) return json({ error: "auth" }, 401, cors);

    const raw = await req.text();
    if (raw.length > MAX_BODY) return json({ error: "size" }, 413, cors);
    let body: { orgId?: unknown; operations?: unknown };
    try { body = JSON.parse(raw); } catch { return json({ error: "json" }, 400, cors); }
    const orgId = typeof body.orgId === "string" && ORG.test(body.orgId) ? body.orgId : null;
    const ops = Array.isArray(body.operations) ? (body.operations as OperationIn[]) : null;
    if (!orgId || !ops || ops.length > MAX_OPS) return json({ error: "shape" }, 400, cors);

    const rows = await deps.sql.unsafe(`select * from public.members where org_id = $1 and user_id = $2 and active`, [orgId, userId]);
    if (!rows[0]) return json({ error: "member" }, 403, cors);
    const actor = fromRow("member", rows[0]) as Member;

    const results: OperationOut[] = [];
    let stop = false;
    for (const op of ops) {
      if (stop) { results.push({ clientOperationId: String(op?.clientOperationId ?? ""), status: "retry" }); continue; }
      const out = await applyOperation(deps, orgId, actor, op);
      results.push(out);
      if (out.status === "retry") stop = true;
    }
    return json({ results }, 200, cors);
  };
}

export async function applyOperation(deps: Pick<SyncDeps, "sql" | "now">, orgId: string, actor: Member, op: OperationIn): Promise<OperationOut> {
  const id = typeof op?.clientOperationId === "string" && UUID.test(op.clientOperationId) ? op.clientOperationId.toLowerCase() : null;
  if (!id) return { clientOperationId: String(op?.clientOperationId ?? ""), status: "rejected", error: "validation", message: "Kennung der Operation ungültig" };
  const { sql } = deps;
  const prior = await sql.unsafe(`select status, error from public.sync_operations where org_id = $1 and client_operation_id = $2`, [orgId, id]);
  if (prior[0]) return prior[0].status === "applied" ? { clientOperationId: op.clientOperationId, status: "applied" } : { clientOperationId: op.clientOperationId, status: "rejected", error: String(prior[0].error ?? "rejected") };

  const parsed = Command.safeParse(op.command);
  const now = (deps.now ?? (() => new Date()))();
  const record = async (status: "applied" | "rejected", error: string | null, cmdType: string, entityId: string, expected: number | null, tx: Sql = sql) => {
    await tx.unsafe(
      `insert into public.sync_operations (org_id, client_operation_id, member_id, entity, entity_id, kind, expected_version, status, error)
       values ($1, $2, $3, $4, $5, $6, $7, $8::sync_status, $9)${status === "rejected" ? " on conflict do nothing" : ""}`,
      [orgId, id, actor.id, cmdType.split(".")[0]!.replace(/[^a-zA-Z]/g, "") || "op", entityId, cmdType.replace(/[^a-zA-Z.]/g, "").slice(0, 60) || "op", expected, status, error?.slice(0, 200) ?? null]);
  };
  if (!parsed.success) {
    await record("rejected", "validation", "invalid", orgId, null);
    return { clientOperationId: op.clientOperationId, status: "rejected", error: "validation", message: parsed.error.issues[0]?.message };
  }
  const cmd = parsed.data;
  const expected = "expectedVersion" in cmd ? cmd.expectedVersion : null;
  const target = firstId(cmd) ?? orgId;
  // Zeit vom Gerät, aber nie in der Zukunft (Uhr falsch gestellt).
  const at = clampTime(op.at, now);

  if (cmd.type === "photo.add") {
    // Die Datei muss vorher hochgeladen sein; sonst später nochmals (das Gerät lädt zuerst hoch).
    const file = await sql.unsafe(`select 1 from storage.objects where bucket_id = 'fotos' and name = $1`, [`${orgId}/${cmd.photoId}`]);
    if (!file[0]) return { clientOperationId: op.clientOperationId, status: "retry", error: "photoMissing" };
  }

  try {
    await sql.begin(async (tx) => {
      // Wer handelt, für den Prüfpfad (ADR 0031); gilt nur in dieser Transaktion
      await tx.unsafe("select set_config('a_real.actor', $1, true)", [actor.id]);
      // Zuerst den Schlüssel belegen: dieselbe Operation zweimal gleichzeitig wartet hier und scheitert dann sauber.
      await record("applied", null, cmd.type, target, expected, tx);
      const res = await execute(cmd, { store: new PgStore(tx, orgId), actor, at, id: idsFor(id) });
      if (!res.ok) throw new Rejected(res.error, res.message);
      await applyWrites(tx, orgId, res.value.writes);
    });
    return { clientOperationId: op.clientOperationId, status: "applied" };
  } catch (e) {
    const again = await sql.unsafe(`select status, error from public.sync_operations where org_id = $1 and client_operation_id = $2`, [orgId, id]).catch(() => []);
    if (again[0]) return again[0].status === "applied" ? { clientOperationId: op.clientOperationId, status: "applied" } : { clientOperationId: op.clientOperationId, status: "rejected", error: String(again[0].error ?? "rejected") };
    const code = e instanceof Rejected ? e.code : pgCode(e);
    if (!code) return { clientOperationId: op.clientOperationId, status: "retry", error: "server" };
    await record("rejected", code, cmd.type, target, expected).catch(() => undefined);
    return { clientOperationId: op.clientOperationId, status: "rejected", error: code, message: e instanceof Error ? e.message.slice(0, 200) : undefined };
  }
}

/** Fehler der Datenbank, die fachlich sind (zweites Netz): ablehnen statt wiederholen. */
function pgCode(e: unknown): string | null {
  const state = (e as { code?: string })?.code;
  switch (state) {
    case "40001": case "23505": return "conflict";
    case "23503": return "notFound";
    case "23514": case "22P02": case "23502": case "22001": return "validation";
    case "42501": return "forbidden";
    default: return null;
  }
}

function clampTime(at: unknown, now: Date): string {
  const t = typeof at === "string" ? new Date(at) : null;
  if (!t || Number.isNaN(t.getTime()) || t.getTime() > now.getTime() + 60_000) return now.toISOString();
  return t.toISOString();
}

function firstId(cmd: Command): string | null {
  for (const k of ["orderId", "issueId", "assetId", "planId", "locationId", "contactId", "itemId", "absenceId", "eventId", "photoId"] as const) {
    const v = (cmd as Record<string, unknown>)[k];
    if (typeof v === "string") return v;
  }
  return null;
}
