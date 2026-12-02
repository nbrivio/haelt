import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createMeldenHandler } from "./melden";
import { createSyncHandler } from "./sync";
import type { Sql } from "./db";

/**
 * Server-Funktionen gegen ein echtes Postgres mit allen Migrationen (wie scripts/db-test.sh).
 * Läuft nur mit PG_TEST_URL (lokal und in der automatischen Prüfung), sonst übersprungen.
 */
const URL_ = process.env.PG_TEST_URL;
const root = fileURLToPath(new URL("../../../", import.meta.url));
const d = URL_ ? describe : describe.skip;

let admin: ReturnType<typeof postgres>;
let sql: ReturnType<typeof postgres>;
const USER_LEAD = "00000000-0000-0000-0000-00000000a001";
const USER_CARE = "00000000-0000-0000-0000-00000000a002";
const USER_B = "00000000-0000-0000-0000-00000000b001";
const tokens: Record<string, string> = { lead: USER_LEAD, care: USER_CARE, b: USER_B };
let handler: (r: Request) => Promise<Response>;
const at = "2026-12-02T07:00:00.000Z";

const call = async (who: string, operations: unknown[], orgId = "org-a") => {
  const res = await handler(new Request("https://x/functions/v1/sync", {
    method: "POST", headers: { authorization: `Bearer ${who}`, origin: "https://a-real.ryse-solutions.ch" }, body: JSON.stringify({ orgId, operations }),
  }));
  return { status: res.status, body: await res.json() as { results: { status: string; error?: string }[] }, headers: res.headers };
};
let n = 0;
const op = (command: unknown, id?: string) => ({ clientOperationId: id ?? `${String(++n).padStart(8, "0")}-0000-4000-8000-000000000000`, at, command });

d("Server-Funktionen", () => {
  beforeAll(async () => {
    const base = new URL(URL_!);
    const dbName = "areal_sync_test";
    admin = postgres({ host: base.hostname, port: Number(base.port || 5432), user: decodeURIComponent(base.username), password: decodeURIComponent(base.password), database: "postgres", onnotice: () => {} });
    await admin.unsafe(`drop database if exists ${dbName}`);
    await admin.unsafe(`create database ${dbName}`);
    sql = postgres({ host: base.hostname, port: Number(base.port || 5432), user: decodeURIComponent(base.username), password: decodeURIComponent(base.password), database: dbName, onnotice: () => {}, max: 4 });
    await sql.file(`${root}supabase/tests/supabase-nachbildung.sql`);
    for (const f of readdirSync(`${root}supabase/migrations`).sort()) await sql.file(`${root}supabase/migrations/${f}`);
    await sql.unsafe(`
      insert into auth.users (id) values ('${USER_LEAD}'), ('${USER_CARE}'), ('${USER_B}');
      insert into public.organizations (id, name) values ('org-a', 'Schule A'), ('org-b', 'Schule B');
      insert into public.members (org_id, id, user_id, display_name, role) values
        ('org-a', 'm-lead', '${USER_LEAD}', 'Leitung A', 'lead'), ('org-a', 'm-care', '${USER_CARE}', 'Hauswart A', 'caretaker'),
        ('org-b', 'm-lead', '${USER_B}', 'Leitung B', 'lead');
      insert into public.locations (org_id, id, parent_id, type, name, code) values
        ('org-a', 'site', null, 'site', 'Anlage A', 'A'), ('org-a', 'b01', 'site', 'building', 'Haus 1', 'B01'),
        ('org-a', 'r1', 'b01', 'room', 'Zimmer 1', 'B01-1'), ('org-b', 'site', null, 'site', 'Anlage B', 'B');
    `);
    handler = createSyncHandler({ sql: sql as unknown as Sql, verify: async (t) => tokens[t] ?? null, now: () => new Date("2026-12-02T08:00:00.000Z"), allowedOrigins: ["https://a-real.ryse-solutions.ch"] });
  });
  afterAll(async () => { await sql?.end(); await admin?.end(); });

describe("sync", () => {

  it("verlangt eine Anmeldung und eine Mitgliedschaft", async () => {
    expect((await call("niemand", [])).status).toBe(401);
    expect((await call("b", [], "org-a")).status).toBe(403);
  });

  it("legt eine Meldung an und antwortet beim zweiten Senden gleich (idempotent)", async () => {
    const o = op({ type: "issue.create", photoIds: [], draft: { locationId: "r1", assetId: null, description: "Wasserhahn tropft", hazard: false, kind: "defect" } });
    const r1 = await call("care", [o]);
    expect(r1.body.results[0]).toMatchObject({ status: "applied" });
    expect(r1.headers.get("access-control-allow-origin")).toBe("https://a-real.ryse-solutions.ch");
    const r2 = await call("care", [o]);
    expect(r2.body.results[0]).toMatchObject({ status: "applied" });
    const rows = await sql`select * from public.issues where org_id = 'org-a'`;
    expect(rows).toHaveLength(1);
    expect(rows[0]!.reporter_id).toBe("m-care");
    // Zeit vom Gerät bleibt, «geändert» setzt der Server
    expect(new Date(rows[0]!.created_at).toISOString()).toBe(at);
  });

  it("Gefahr: Meldung und kritischer Auftrag in einer Transaktion, gleiche Kennungen wie auf dem Gerät", async () => {
    const id = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
    const r = await call("care", [op({ type: "issue.create", photoIds: [], draft: { locationId: "b01", assetId: null, description: "Glas auf dem Pausenplatz", hazard: true, kind: "hazard" } }, id)]);
    expect(r.body.results[0]?.status).toBe("applied");
    const orders = await sql`select * from public.work_orders where org_id = 'org-a' and priority = 'critical'`;
    expect(orders).toHaveLength(1);
    // Meldung …001, Auftrag …002: dieselbe Reihenfolge wie auf dem Gerät
    expect(orders[0]!.id).toBe("aaaaaaaa-bbbb-4ccc-8ddd-000000000002");
  });

  it("prüft Rechte auf dem Server: Hauswartung darf keine Aufträge anlegen", async () => {
    const r = await call("care", [op({ type: "order.create", draft: { title: "Test", priority: "normal", ownerId: null, dueAt: null, locationId: "b01", assetId: null } })]);
    expect(r.body.results[0]).toMatchObject({ status: "rejected", error: "forbidden" });
    const recorded = await sql`select status, error from public.sync_operations where error = 'forbidden'`;
    expect(recorded).toHaveLength(1);
  });

  it("Auftrag über alle Schritte; veraltete Version gibt Konflikt statt Überschreiben", async () => {
    const create = op({ type: "order.create", draft: { title: "Storen klemmt", priority: "normal", ownerId: "m-care", dueAt: null, locationId: "r1", assetId: null, repeat: { unit: "week", every: 1 } } }, "bbbbbbbb-0000-4000-8000-000000000000");
    const rc = await call("lead", [create]); if (rc.body.results[0]?.status !== "applied") throw new Error(JSON.stringify(rc.body));
    const orderId = "bbbbbbbb-0000-4000-8000-000000000001";
    const r = await call("care", [
      op({ type: "order.transition", orderId, expectedVersion: 0, action: { type: "start" }, photoIds: [] }),
      op({ type: "order.transition", orderId, expectedVersion: 1, action: { type: "complete", summary: "Repariert" }, photoIds: [] }),
    ]);
    expect(r.body.results.map((x) => x.status)).toEqual(["applied", "applied"]);
    const stale = await call("lead", [op({ type: "order.transition", orderId, expectedVersion: 0, action: { type: "cancel", reason: "x" }, photoIds: [] })]);
    expect(stale.body.results[0]).toMatchObject({ status: "rejected", error: "conflict" });
    const [o] = await sql`select status, version from public.work_orders where org_id = 'org-a' and id = ${orderId}`;
    expect(o).toMatchObject({ status: "completed", version: 2 });
    // Wiederholen: genau ein Nachfolger, wieder der Person zugewiesen
    const follow = await sql`select * from public.work_orders where org_id = 'org-a' and repeat_of = ${orderId}`;
    expect(follow).toHaveLength(1);
    expect(follow[0]).toMatchObject({ owner_id: "m-care", status: "assigned" });
    const events = await sql`select action from public.order_events where org_id = 'org-a' and order_id = ${orderId} order by created_at, action`;
    expect(events.map((e) => e.action).sort()).toEqual(["complete", "created", "start"]);
  });

  it("Fotos: erst nach dem Hochladen; kritischer Abschluss braucht Foto und zweite Person", async () => {
    const photoOp = "cccccccc-0000-4000-8000-000000000000";
    const photoId = "cccccccc-0000-4000-8000-000000000001";
    const add = op({ type: "photo.add", photoId, mime: "image/jpeg", size: 1234 }, photoOp);
    expect((await call("care", [add])).body.results[0]).toMatchObject({ status: "retry", error: "photoMissing" });
    await sql`insert into storage.objects (bucket_id, name) values ('fotos', ${`org-a/${photoId}`})`;
    expect((await call("care", [add])).body.results[0]?.status).toBe("applied");
    const [crit] = await sql`select id, version from public.work_orders where org_id = 'org-a' and priority = 'critical'`;
    const id = crit!.id as string;
    const r = await call("care", [
      op({ type: "order.transition", orderId: id, expectedVersion: 0, action: { type: "assign", ownerId: "m-care" }, photoIds: [] }),
      op({ type: "order.transition", orderId: id, expectedVersion: 1, action: { type: "start" }, photoIds: [] }),
      op({ type: "order.transition", orderId: id, expectedVersion: 2, action: { type: "submit", summary: "Weggeräumt" }, photoIds: [photoId] }),
    ]);
    expect(r.body.results.map((x) => x.status)).toEqual(["applied", "applied", "applied"]);
    const ok = await call("lead", [op({ type: "order.transition", orderId: id, expectedVersion: 3, action: { type: "approve" }, photoIds: [] })]);
    expect(ok.body.results[0]?.status).toBe("applied");
    const [done] = await sql`select status, reviewed_by_id, evidence_photo_ids from public.work_orders where org_id = 'org-a' and id = ${id}`;
    expect(done).toMatchObject({ status: "completed", reviewed_by_id: "m-lead", evidence_photo_ids: [photoId] });
  });

  it("Mandantengrenze: Kennungen aus einem fremden Mandanten gibt es nicht", async () => {
    const r = await call("b", [op({ type: "issue.create", photoIds: [], draft: { locationId: "r1", assetId: null, description: "fremd", hazard: false } })], "org-b");
    expect(r.body.results[0]).toMatchObject({ status: "rejected", error: "notFound" });
  });

  it("Inventarnummern vergibt der Server fortlaufend", async () => {
    const draft = { name: "Leiter", category: "Werkzeug", locationId: "r1", condition: "good", serialNumber: null, manufacturer: null, notes: null };
    const r = await call("care", [op({ type: "asset.create", draft, qrToken: "abcdefghjkmnpqrs1234" }), op({ type: "asset.create", draft, qrToken: "abcdefghjkmnpqrs5678" })]);
    expect(r.body.results.map((x) => x.status)).toEqual(["applied", "applied"]);
    const tags = await sql`select asset_tag from public.assets where org_id = 'org-a' order by asset_tag`;
    expect(tags.map((t) => t.asset_tag)).toEqual(["INV-0001", "INV-0002"]);
  });

  it("Lager: Entnahmen von zwei Geräten addieren sich; Zählen braucht den aktuellen Stand", async () => {
    const create = op({ type: "stock.create", draft: { name: "WC-Papier", unit: "Rollen", quantity: 10, minQuantity: 5, locationId: "r1" } }, "dddddddd-0000-4000-8000-000000000000");
    expect((await call("care", [create])).body.results[0]?.status).toBe("applied");
    const itemId = "dddddddd-0000-4000-8000-000000000001";
    await call("care", [op({ type: "stock.move", itemId, reason: "take", amount: 3, orderId: null })]);
    await call("lead", [op({ type: "stock.move", itemId, reason: "take", amount: 2, orderId: null })]);
    const [item] = await sql`select quantity, version from public.stock_items where org_id = 'org-a' and id = ${itemId}`;
    expect(Number(item!.quantity)).toBe(5);
    const stale = await call("care", [op({ type: "stock.count", itemId, expectedVersion: 0, quantity: 7 })]);
    expect(stale.body.results[0]).toMatchObject({ status: "rejected", error: "conflict" });
  });

  it("Übergabe: offene Aufträge gehen an die Vertretung, mit Verlauf", async () => {
    const r = await call("lead", [op({ type: "absence.create", draft: { memberId: "m-care", deputyId: "m-lead", startsAt: at, endsAt: "2026-12-09T17:00:00.000Z", note: "Ferien" } })]);
    expect(r.body.results[0]?.status).toBe("applied");
    const open = await sql`select count(*)::int as n from public.work_orders where org_id = 'org-a' and owner_id = 'm-care' and status in ('assigned', 'inProgress', 'blocked')`;
    expect(open[0]!.n).toBe(0);
    const handed = await sql`select count(*)::int as n from public.order_events where org_id = 'org-a' and action = 'handover'`;
    expect(handed[0]!.n).toBeGreaterThan(0);
  });

  it("Areal verwalten: Raum anlegen und verschieben, Adresse des Areals, Code eindeutig, Rechte", async () => {
    const r = await call("care", [op({ type: "location.create", input: { parentId: "b01", type: "room", name: "Werkraum", code: "B01-W" } }, "eeeeeeee-0000-4000-8000-000000000000")]);
    expect(r.body.results[0]?.status).toBe("applied");
    const dup = await call("care", [op({ type: "location.create", input: { parentId: "b01", type: "room", name: "X", code: "b01-w" } })]);
    expect(dup.body.results[0]).toMatchObject({ status: "rejected", error: "validation" });
    expect((await call("care", [op({ type: "location.create", input: { parentId: "site", type: "building", name: "Pavillon", code: "B9" } })])).body.results[0]).toMatchObject({ error: "forbidden" });
    const [site] = await sql`select version from public.locations where org_id = 'org-a' and id = 'site'`;
    const upd = await call("lead", [op({ type: "location.update", locationId: "site", expectedVersion: site!.version, patch: { addresses: ["St. Gallerstrasse 58, 9325 Roggwil TG"], point: { lat: 47.5002, lon: 9.3972 } } })]);
    expect(upd.body.results[0]?.status).toBe("applied");
    const [s2] = await sql`select addresses, lat, lon, geo_source from public.locations where org_id = 'org-a' and id = 'site'`;
    expect(s2).toMatchObject({ addresses: ["St. Gallerstrasse 58, 9325 Roggwil TG"], geo_source: "manual" });
    // Prüfpfad (ADR 0031): Änderung mit handelnder Person und intakter Kette
    const [log] = await sql`select actor, op, changed from audit.log where org_id = 'org-a' and tbl = 'locations' and row_id = 'site' order by id desc limit 1`;
    expect(log).toMatchObject({ op: "UPDATE" });
    expect(String(log!.actor)).toMatch(/^m-/);
    const [chain] = await sql`select ok from audit.verify('org-a')`;
    expect(chain).toMatchObject({ ok: true });
    expect(Number(s2!.lat)).toBeCloseTo(47.5002);
  });

  it("Wiederkehrende Arbeit: anlegen mit Rhythmus, Einsatz, Person; erledigen ohne Checkliste; aussetzen", async () => {
    const draft = { name: "Wartung Spielplatz", kind: "work", locationId: "b01", intervalDays: 90, items: [], firstDueAt: "2026-12-10T07:00:00.000Z",
      schedule: { unit: "month", every: 3 }, estimateMinutes: 180, ownerId: "m-care", assetId: null };
    const c = await call("lead", [op({ type: "control.planCreate", draft }, "ffffffff-0000-4000-8000-000000000000")]);
    expect(c.body.results[0]?.status).toBe("applied");
    const planId = "ffffffff-0000-4000-8000-000000000001";
    const [p] = await sql`select kind, schedule, estimate_minutes, owner_id, items from public.control_plans where org_id = 'org-a' and id = ${planId}`;
    expect(p).toMatchObject({ kind: "work", schedule: { unit: "month", every: 3 }, estimate_minutes: 180, owner_id: "m-care", items: [] });
    const done = await call("care", [op({ type: "control.complete", planId, expectedVersion: 0, results: [], note: "Alles nachgezogen", minutes: 150 })]);
    expect(done.body.results[0]?.status).toBe("applied");
    const [run] = await sql`select note, minutes, results from public.control_runs where org_id = 'org-a' and plan_id = ${planId}`;
    expect(run).toMatchObject({ note: "Alles nachgezogen", minutes: 150, results: [] });
    const pause = await call("lead", [op({ type: "control.planPause", planId, expectedVersion: 1, until: "2027-06-01T00:00:00.000Z" })]);
    expect(pause.body.results[0]?.status).toBe("applied");
  });

  it("lehnt unbekannte Befehle und kaputte Eingaben ab, ohne abzustürzen", async () => {
    const r = await call("lead", [op({ type: "drop.table" }), { clientOperationId: "kaputt", at, command: {} }]);
    expect(r.body.results.map((x) => x.error)).toEqual(["validation", "validation"]);
  });
});

describe("melden", () => {
  let melden: (r: Request) => Promise<Response>;
  const uploaded: string[] = [];
  const T = "QrSchluesselFuerZimmer1abcd";
  beforeAll(async () => {
    await sql`update public.locations set report_token = ${T}, version = version + 1 where org_id = 'org-a' and id = 'r1'`;
    melden = createMeldenHandler({
      sql: sql as unknown as Sql, allowedOrigins: ["https://a-real.ryse-solutions.ch"], salt: "test",
      uploadPhoto: async (path) => { uploaded.push(path); await sql`insert into storage.objects (bucket_id, name) values ('fotos', ${path})`; return true; },
    });
  });
  const post = (body: unknown, ip = "203.0.113.7") => melden(new Request("https://x/functions/v1/melden", { method: "POST", headers: { "x-forwarded-for": ip }, body: JSON.stringify(body) }));

  it("zeigt den Ort zum QR-Schlüssel, nicht mehr", async () => {
    const res = await melden(new Request(`https://x/functions/v1/melden?t=${T}`));
    expect(await res.json()).toEqual({ org: "Schule A", name: "Zimmer 1", code: "B01-1", building: "Haus 1" });
    expect((await melden(new Request("https://x/functions/v1/melden?t=falsch1234567890abcdefgh"))).status).toBe(404);
  });

  it("nimmt eine Meldung mit Foto an und gibt nur den Status zurück", async () => {
    // kleinstes gültiges JPEG-Kopfstück plus Füllung
    const jpeg = new Uint8Array(200); jpeg.set([0xff, 0xd8, 0xff, 0xe0]);
    const res = await post({ t: T, kind: "defect", description: "Beamer geht nicht", contact: "Frau Huber, 3. Klasse", photo: { data: Buffer.from(jpeg).toString("base64") } });
    expect(res.status).toBe(201);
    const { status } = await res.json() as { status: string };
    expect(uploaded).toHaveLength(1);
    const [issue] = await sql`select reporter_id, reporter_contact, extensions.pgp_sym_decrypt(reporter_contact_enc, private.field_key()) as kontakt, photo_ids, status from public.issues where status_token = ${status}`;
    // Kontakt nur verschlüsselt gespeichert (ADR 0031)
    expect(issue).toMatchObject({ reporter_id: "extern", reporter_contact: null, kontakt: "Frau Huber, 3. Klasse", status: "new" });
    expect(issue!.photo_ids).toHaveLength(1);
    const s = await (await melden(new Request(`https://x/functions/v1/melden?s=${status}`))).json();
    expect(s).toMatchObject({ found: true, state: "received", location: "Zimmer 1" });
    expect(JSON.stringify(s)).not.toContain("Huber");
  });

  it("weist falsche Fotos ab und begrenzt die Menge", async () => {
    expect((await post({ t: T, kind: "defect", description: "x y z", photo: { data: Buffer.from("<svg onload=alert(1)>".repeat(10)).toString("base64") } })).status).toBe(400);
    expect((await post({ t: T, kind: "fire", description: "abc" })).status).toBe(400);
    const codes: number[] = [];
    for (let i = 0; i < 7; i++) codes.push((await post({ t: T, kind: "dirty", description: `Papier am Boden ${i}` }, "198.51.100.9")).status);
    expect(codes.slice(0, 6).every((c) => c === 201)).toBe(true);
    expect(codes[6]).toBe(429);
  });
});
});
