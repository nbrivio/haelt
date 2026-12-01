import "fake-indexeddb/auto";
import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { LocalRepository, Sync, type Remote } from "@a-real/data";
import type { Member } from "@a-real/domain";
import { createSyncHandler } from "./sync";
import type { Sql } from "./db";

/**
 * Zwei Geräte, ein Server: Gerät (IndexedDB, Postausgang, Sync) gegen die echte Server-Funktion und Postgres
 * mit allen Migrationen. Nur mit PG_TEST_URL.
 */
const URL_ = process.env.PG_TEST_URL;
const root = fileURLToPath(new URL("../../../", import.meta.url));
const d = URL_ ? describe : describe.skip;
let admin: ReturnType<typeof postgres>;
let sql: ReturnType<typeof postgres>;
const LEAD = "00000000-0000-0000-0000-0000000000a1";
const CARE = "00000000-0000-0000-0000-0000000000a2";
const files = new Map<string, Blob>();

function remoteFor(userId: string, state: { online: boolean }): Remote {
  const handler = createSyncHandler({ sql: sql as unknown as Sql, verify: async (t) => t, allowedOrigins: [] });
  const guard = () => { if (!state.online) throw new TypeError("Failed to fetch"); };
  return {
    async push(orgId, operations) {
      guard();
      const res = await handler(new Request("https://x/sync", { method: "POST", headers: { authorization: `Bearer ${userId}` }, body: JSON.stringify({ orgId, operations }) }));
      if (!res.ok) throw new Error(`Server ${res.status}`);
      return ((await res.json()) as { results: never[] }).results;
    },
    async pull(table, orgId, since, offset, limit) {
      guard();
      // Wie RLS: nur der eigene Mandant
      const where = table === "organizations" ? "id = $1" : "org_id = $1";
      return sql.unsafe(`select * from public.${table} where ${where} and ($2::timestamptz is null or updated_at >= $2::timestamptz) order by updated_at, ${table === "organizations" ? "id" : "id"} offset $3 limit $4`, [orgId, since, offset, limit]);
    },
    async uploadPhoto(path, blob) {
      guard();
      files.set(path, blob);
      await sql`insert into storage.objects (bucket_id, name) values ('fotos', ${path}) on conflict do nothing`;
    },
    async downloadPhoto(path) { guard(); return files.get(path); },
  };
}

d("Zwei Geräte, ein Server", () => {
  let a: LocalRepository, b: LocalRepository, syncA: Sync, syncB: Sync;
  const net = { online: true };
  let lead: Member, care: Member;

  beforeAll(async () => {
    const base = new URL(URL_!);
    const conn = { host: base.hostname, port: Number(base.port || 5432), user: decodeURIComponent(base.username), password: decodeURIComponent(base.password), onnotice: () => {} };
    admin = postgres({ ...conn, database: "postgres" });
    await admin.unsafe("drop database if exists areal_e2e_test");
    await admin.unsafe("create database areal_e2e_test");
    sql = postgres({ ...conn, database: "areal_e2e_test", max: 4 });
    await sql.file(`${root}supabase/tests/supabase-nachbildung.sql`);
    for (const f of readdirSync(`${root}supabase/migrations`).sort()) await sql.file(`${root}supabase/migrations/${f}`);
    await sql.unsafe(`
      insert into auth.users (id) values ('${LEAD}'), ('${CARE}');
      insert into public.organizations (id, name) values ('roggwil', 'Primarschule Roggwil');
      insert into public.members (org_id, id, user_id, display_name, role) values ('roggwil', 'p-lead', '${LEAD}', 'M. Keller', 'lead'), ('roggwil', 'p-care', '${CARE}', 'A. Brunner', 'caretaker');
      insert into public.locations (org_id, id, parent_id, type, name, code) values ('roggwil', 'site', null, 'site', 'Schulanlage', 'ROG'), ('roggwil', 'b04', 'site', 'building', 'Turnhalle', 'B04');
    `);
    a = new LocalRepository("roggwil", "geraet-a");
    b = new LocalRepository("roggwil", "geraet-b");
    syncA = new Sync(a, remoteFor(LEAD, net));
    syncB = new Sync(b, remoteFor(CARE, net));
  });
  afterAll(async () => { await sql?.end(); await admin?.end(); });

  it("erster Abgleich bringt Team und Areal auf ein neues Gerät", async () => {
    expect(await syncA.hasData()).toBe(false);
    expect((await syncA.run()).phase).toBe("idle");
    await syncB.run();
    expect((await a.org()).name).toBe("Primarschule Roggwil");
    expect((await b.locations()).map((l) => l.code).sort()).toEqual(["B04", "ROG"]);
    lead = (await a.members()).find((m) => m.id === "p-lead")!;
    care = (await b.members()).find((m) => m.id === "p-care")!;
  });

  it("Leitung weist zu, Hauswart sieht es, erledigt mit Foto, Leitung sieht das Foto", async () => {
    const o = await a.createOrder({ title: "Ballwand befestigen", locationId: "b04", assetId: null, priority: "high", ownerId: "p-care", dueAt: null }, lead);
    if (!o.ok) throw new Error(o.error);
    expect((await syncA.run()).pending).toBe(0);
    await syncB.run();
    const seen = await b.order(o.value.id);
    expect(seen).toMatchObject({ title: "Ballwand befestigen", ownerId: "p-care", status: "assigned" });
    const s1 = await b.transition(o.value.id, seen!.version, { type: "start" }, [], care);
    if (!s1.ok) throw new Error(s1.error);
    const photo = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 1, 2, 3])], { type: "image/jpeg" });
    const s2 = await b.transition(o.value.id, s1.value.version, { type: "submit", summary: "Neu verschraubt" }, [photo], care);
    if (!s2.ok) throw new Error(s2.error);
    expect((await syncB.run()).pending).toBe(0);
    await syncA.run();
    const atLead = await a.order(o.value.id);
    expect(atLead).toMatchObject({ status: "review", completionSummary: "Neu verschraubt" });
    const blob = await a.photo(atLead!.evidencePhotoIds[0]!);
    expect(blob?.size).toBe(6);
    expect((await a.orderEvents(o.value.id)).map((e) => e.action).sort()).toEqual(["created", "start", "submit"]);
  });

  it("ohne Netz bleibt alles auf dem Gerät und geht beim nächsten Mal", async () => {
    net.online = false;
    const r = await b.createIssue({ locationId: "b04", assetId: null, description: "Garderobe: Haken lose", hazard: false, kind: "defect" }, [], care);
    expect(r.ok).toBe(true);
    const s = await syncB.run();
    expect(s.phase).toBe("offline");
    expect(s.pending).toBe(1);
    net.online = true;
    expect((await syncB.run()).pending).toBe(0);
    await syncA.run();
    expect((await a.issues()).some((i) => i.description === "Garderobe: Haken lose")).toBe(true);
  });

  it("gleichzeitig auf zwei Geräten: der zweite bekommt einen Hinweis, das Gerät zeigt danach den Stand des Servers", async () => {
    const o = await a.createOrder({ title: "Licht Halle 2", locationId: "b04", assetId: null, priority: "normal", ownerId: "p-care", dueAt: null }, lead);
    if (!o.ok) throw new Error(o.error);
    await syncA.run(); await syncB.run();
    // A bricht ab, B beginnt – beide auf Version 0
    expect((await a.transition(o.value.id, 0, { type: "cancel", reason: "Doppelt erfasst" }, [], lead)).ok).toBe(true);
    expect((await b.transition(o.value.id, 0, { type: "start" }, [], care)).ok).toBe(true);
    await syncA.run();
    const s = await syncB.run();
    expect(s.rejected).toHaveLength(1);
    expect(s.rejected[0]?.error).toBe("conflict");
    expect((await b.order(o.value.id))?.status).toBe("cancelled");
    await syncB.acknowledge();
    expect(syncB.state.rejected).toHaveLength(0);
  });

  it("abgelehnte neue Einträge verschwinden vom Gerät", async () => {
    // Rolle auf dem Server entzogen, das Gerät weiss es noch nicht
    await sql`update public.members set role = 'cleaning', version = version + 1 where org_id = 'roggwil' and id = 'p-care'`;
    const asset = await b.createAsset({ name: "Leiter", category: "Werkzeug", locationId: "b04", condition: "good", serialNumber: null, manufacturer: null, notes: null }, care);
    expect(asset.ok).toBe(true);
    const s = await syncB.run();
    expect(s.rejected.some((o) => o.error === "forbidden")).toBe(true);
    expect(await b.asset(asset.ok ? asset.value.id : "")).toBeUndefined();
    expect((await b.members()).find((m) => m.id === "p-care")?.role).toBe("cleaning");
  });
});
