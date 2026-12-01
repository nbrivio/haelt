import { EXTERNAL_MEMBER_ID, idsFor, type IssueKind, type Member } from "@a-real/domain";
import type { Sql } from "./db";
import { applyOperation } from "./sync";
import { corsHeaders, json } from "./http";

/**
 * Server-Funktion «melden» (ADR 0022): Meldungen ohne Konto über den QR an einer Tür.
 *
 * - Nur mit gültigem QR-Schlüssel eines Orts; der Ort steht fest, die meldende Person wählt ihn nicht.
 * - Mengenbegrenzung pro Gerät (Prüfsumme der Adresse, keine Adresse gespeichert) und pro Ort.
 * - Foto freiwillig: nur JPEG, PNG oder WebP, höchstens 5 MB, Dateikopf wird geprüft.
 * - Die Meldung entsteht mit derselben Logik wie im Team (Befehl «issue.create»); Absender ist «Von aussen».
 * - Rückmeldung nur über einen eigenen Status-Schlüssel, ohne interne Notizen oder Namen.
 */
export interface MeldenDeps {
  sql: Sql;
  allowedOrigins: string[];
  /** Foto in den privaten Speicher legen (mit dem Dienstschlüssel). */
  uploadPhoto(path: string, bytes: Uint8Array, mime: string): Promise<boolean>;
  /** Geheimer Zusatz für die Prüfsumme der Adresse. */
  salt: string;
  now?: () => Date;
  randomId?: () => string;
}

const TOKEN = /^[A-Za-z0-9]{20,64}$/;
const KINDS: IssueKind[] = ["defect", "dirty", "missing", "hazard"];
const PER_CLIENT_HOUR = 6;
const PER_LOCATION_DAY = 40;
const MAX_PHOTO = 5 * 1024 * 1024;

export function createMeldenHandler(deps: MeldenDeps) {
  const now = deps.now ?? (() => new Date());
  const rid = deps.randomId ?? (() => crypto.randomUUID());
  return async (req: Request): Promise<Response> => {
    const cors = corsHeaders(req, deps.allowedOrigins);
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    const url = new URL(req.url);
    try {
      if (req.method === "GET" && url.searchParams.has("s")) return json(await status(deps.sql, url.searchParams.get("s") ?? ""), 200, cors);
      if (req.method === "GET") {
        const place = await locate(deps.sql, url.searchParams.get("t") ?? "");
        return place ? json({ org: place.orgName, name: place.name, code: place.code, building: place.building }, 200, cors) : json({ error: "unknown" }, 404, cors);
      }
      if (req.method !== "POST") return json({ error: "method" }, 405, cors);
      const raw = await req.text();
      if (raw.length > 8_000_000) return json({ error: "size" }, 413, cors);
      let b: Record<string, unknown>;
      try { b = JSON.parse(raw); } catch { return json({ error: "json" }, 400, cors); }
      // Feld nur für Programme: Menschen sehen es nicht.
      if (typeof b.website === "string" && b.website.length > 0) return json({ ok: true, status: null }, 200, cors);
      const place = await locate(deps.sql, String(b.t ?? ""));
      if (!place) return json({ error: "unknown" }, 404, cors);
      const kind = KINDS.includes(b.kind as IssueKind) ? (b.kind as IssueKind) : null;
      const description = typeof b.description === "string" ? b.description.trim().slice(0, 1000) : "";
      const contact = typeof b.contact === "string" ? b.contact.trim().slice(0, 120) || null : null;
      if (!kind) return json({ error: "kind" }, 400, cors);
      const photo = parsePhoto(b.photo);
      if (photo === "invalid") return json({ error: "photo" }, 400, cors);
      if (description.length < 3 && !photo) return json({ error: "description" }, 400, cors);

      const client = await sha256(`${deps.salt}:${clientAddress(req)}`);
      const hour = await deps.sql.unsafe(`select count(*)::int as n from private.external_reports where client_hash = $1 and created_at > now() - interval '1 hour'`, [client]);
      const day = await deps.sql.unsafe(`select count(*)::int as n from private.external_reports where org_id = $1 and location_id = $2 and created_at > now() - interval '1 day'`, [place.orgId, place.id]);
      if (Number(hour[0]?.n) >= PER_CLIENT_HOUR || Number(day[0]?.n) >= PER_LOCATION_DAY) return json({ error: "limit" }, 429, cors);

      await deps.sql.unsafe(
        `insert into public.members (org_id, id, display_name, role, active) values ($1, $2, 'Von aussen', 'caretaker', false) on conflict do nothing`, [place.orgId, EXTERNAL_MEMBER_ID]);
      const actor: Member = { id: EXTERNAL_MEMBER_ID, orgId: place.orgId, displayName: "Von aussen", role: "caretaker", active: true, createdAt: now().toISOString(), updatedAt: now().toISOString(), version: 0, userId: null };
      const at = now().toISOString();
      const photoIds: string[] = [];
      if (photo) {
        const op = rid();
        const photoId = idsFor(op)();
        if (!(await deps.uploadPhoto(`${place.orgId}/${photoId}`, photo.bytes, photo.mime))) return json({ error: "photo" }, 502, cors);
        const r = await applyOperation(deps, place.orgId, actor, { clientOperationId: op, at, command: { type: "photo.add", photoId, mime: photo.mime, size: photo.bytes.length } });
        if (r.status !== "applied") return json({ error: "photo" }, 502, cors);
        photoIds.push(photoId);
      }
      const statusToken = token(28);
      const r = await applyOperation(deps, place.orgId, actor, {
        clientOperationId: rid(), at,
        command: {
          type: "issue.create", photoIds, reporterContact: contact, statusToken,
          draft: { locationId: place.id, assetId: null, description: description.length >= 3 ? description : "Siehe Foto", hazard: kind === "hazard", kind },
        },
      });
      if (r.status !== "applied") return json({ error: r.error ?? "server" }, r.status === "retry" ? 503 : 400, cors);
      await deps.sql.unsafe(`insert into private.external_reports (org_id, location_id, client_hash) values ($1, $2, $3)`, [place.orgId, place.id, client]);
      return json({ ok: true, status: statusToken }, 201, cors);
    } catch {
      return json({ error: "server" }, 503, cors);
    }
  };
}

interface Place { orgId: string; orgName: string; id: string; name: string; code: string; building: string | null }

async function locate(sql: Sql, t: string): Promise<Place | null> {
  if (!TOKEN.test(t)) return null;
  const rows = await sql.unsafe(
    `select l.org_id, o.name as org_name, l.id, l.name, l.code, p.name as parent_name, p.type as parent_type
       from public.locations l join public.organizations o on o.id = l.org_id
       left join public.locations p on p.org_id = l.org_id and p.id = l.parent_id
      where l.report_token = $1 and l.archived_at is null`, [t]);
  const r = rows[0];
  if (!r) return null;
  return { orgId: String(r.org_id), orgName: String(r.org_name), id: String(r.id), name: String(r.name), code: String(r.code), building: r.parent_type === "site" || !r.parent_name ? null : String(r.parent_name) };
}

/** Was die meldende Person sehen darf: Stand in drei Wörtern, Ort, Zeitpunkte. Keine Namen, keine Notizen. */
async function status(sql: Sql, s: string) {
  if (!TOKEN.test(s)) return { found: false };
  const rows = await sql.unsafe(
    `select i.status as issue_status, i.created_at, i.updated_at, i.kind, l.name as location, w.status as order_status, w.updated_at as order_updated
       from public.issues i join public.locations l on l.org_id = i.org_id and l.id = i.location_id
       left join public.work_orders w on w.org_id = i.org_id and w.id = i.related_order_id
      where i.status_token = $1`, [s]);
  const r = rows[0];
  if (!r) return { found: false };
  const os = r.order_status as string | null;
  const state = r.issue_status === "dismissed" ? "closed"
    : r.issue_status === "resolved" || os === "completed" ? "done"
      : os === "inProgress" || os === "blocked" || os === "review" || os === "assigned" ? "inProgress"
        : "received";
  const updated = [r.updated_at, r.order_updated].filter(Boolean).map((d) => new Date(d as string).getTime());
  return { found: true, state, location: r.location, kind: r.kind, createdAt: new Date(r.created_at as string).toISOString(), updatedAt: new Date(Math.max(...updated)).toISOString() };
}

function parsePhoto(p: unknown): { mime: "image/jpeg" | "image/png" | "image/webp"; bytes: Uint8Array } | null | "invalid" {
  if (p === null || p === undefined) return null;
  if (typeof p !== "object") return "invalid";
  const { data } = p as { data?: unknown };
  if (typeof data !== "string" || data.length > MAX_PHOTO * 1.4) return "invalid";
  let bytes: Uint8Array;
  try { bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0)); } catch { return "invalid"; }
  if (bytes.length < 100 || bytes.length > MAX_PHOTO) return "invalid";
  // Dateikopf statt Angabe des Browsers
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return { mime: "image/jpeg", bytes };
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return { mime: "image/png", bytes };
  if (String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP") return { mime: "image/webp", bytes };
  return "invalid";
}

function clientAddress(req: Request): string {
  return (req.headers.get("x-forwarded-for") ?? "").split(",")[0]?.trim() || req.headers.get("cf-connecting-ip") || "unbekannt";
}

async function sha256(s: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, "0")).join("");
}

function token(n: number): string {
  const abc = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => abc[b % abc.length]).join("");
}
