import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import type { Member } from "@haelt/domain";
import { LocalRepository } from "./local";

let repo: LocalRepository;
let lead: Member, care: Member, clean: Member;
let n = 0;

beforeEach(async () => {
  repo = new LocalRepository(undefined, `t${n++}`);
  const ms = await repo.members();
  lead = ms.find((m) => m.role === "lead")!;
  care = ms.find((m) => m.role === "caretaker")!;
  clean = ms.find((m) => m.role === "cleaning")!;
});
const val = <T,>(r: { ok: true; value: T } | { ok: false; error: string }) => {
  if (!r.ok) throw new Error(r.error);
  return r.value;
};
const draft = { name: "Leiter", category: "Werkzeug", locationId: "b04-gr", condition: "good" as const, serialNumber: "SN-1", manufacturer: null, notes: null };

describe("Objekte", () => {
  it("legt ein Objekt mit Etikett, Historie und Postausgang an", async () => {
    const a = val(await repo.createAsset(draft, care));
    expect(a.assetTag).toBe("HT-000006");
    expect(a.qrToken).toHaveLength(24);
    expect((await repo.assetByToken(a.qrToken))?.id).toBe(a.id);
    expect((await repo.assetEvents(a.id))[0]?.type).toBe("created");
    expect((await repo.outbox()).some((o) => o.entityId === a.id && o.status === "pending")).toBe(true);
    expect((await repo.findDuplicateSerial("sn-1"))?.id).toBe(a.id);
  });
  it("verweigert Reinigung und fremde Mandanten", async () => {
    expect(await repo.createAsset(draft, clean)).toMatchObject({ ok: false, error: "forbidden" });
    expect(await repo.createAsset(draft, { ...lead, orgId: "other" })).toMatchObject({ ok: false, error: "forbidden" });
  });
  it("validiert Pflichtfelder und Standort", async () => {
    expect(await repo.createAsset({ ...draft, name: " " }, care)).toMatchObject({ ok: false, error: "validation" });
    expect(await repo.createAsset({ ...draft, locationId: "nope" }, care)).toMatchObject({ ok: false, error: "notFound" });
  });
});

describe("Meldung bis Abschluss", () => {
  it("führt den ganzen Schnitt durch und schreibt die Historie am Objekt", async () => {
    const { issue, order } = val(await repo.createIssue({ locationId: "b04-gr", assetId: "a1", description: "Rolle blockiert", hazard: false }, [], clean));
    expect(order).toBeNull();
    expect(await repo.convertIssue(issue.id, { title: "Rolle ersetzen", priority: "normal", ownerId: care.id, dueAt: null }, care)).toMatchObject({ ok: false, error: "forbidden" });
    let o = val(await repo.convertIssue(issue.id, { title: "Rolle ersetzen", priority: "normal", ownerId: care.id, dueAt: null }, lead));
    expect(o.status).toBe("assigned");
    expect(await repo.convertIssue(issue.id, { title: "x", priority: "normal", ownerId: null, dueAt: null }, lead)).toMatchObject({ ok: false, error: "conflict" });
    o = val(await repo.transition(o.id, o.version, { type: "start" }, [], care));
    o = val(await repo.transition(o.id, o.version, { type: "submit", summary: "Rolle ersetzt" }, [new Blob(["x"], { type: "image/jpeg" })], care));
    expect(o.evidencePhotoIds).toHaveLength(1);
    expect(await repo.photo(o.evidencePhotoIds[0]!)).toBeDefined();
    o = val(await repo.transition(o.id, o.version, { type: "approve" }, [], lead));
    expect(o.status).toBe("completed");
    expect((await repo.issues()).find((i) => i.id === issue.id)?.status).toBe("resolved");
    expect((await repo.assetEvents("a1")).map((e) => e.type)).toEqual(expect.arrayContaining(["issueReported", "orderCompleted", "created"]));
    expect((await repo.orderEvents(o.id)).map((e) => e.action)).toEqual(expect.arrayContaining(["created", "start", "submit", "approve"]));
  });
  it("erkennt veraltete Stände als Konflikt statt zu überschreiben", async () => {
    const o = (await repo.order("w2"))!;
    val(await repo.transition(o.id, o.version, { type: "assign", ownerId: care.id }, [], lead));
    expect(await repo.transition(o.id, o.version, { type: "assign", ownerId: lead.id }, [], lead)).toMatchObject({ ok: false, error: "conflict" });
    expect((await repo.order("w2"))?.ownerId).toBe(care.id);
  });
  it("Gefahr erzeugt sofort einen kritischen Auftrag, der Prüfung und Nachweis braucht", async () => {
    const { order } = val(await repo.createIssue({ locationId: "b04-h2", assetId: "a2", description: "Sprossenwand lose", hazard: true }, [], clean));
    expect(order?.priority).toBe("critical");
    let o = val(await repo.transition(order!.id, order!.version, { type: "assign", ownerId: care.id }, [], lead));
    o = val(await repo.transition(o.id, o.version, { type: "start" }, [], care));
    expect(await repo.transition(o.id, o.version, { type: "complete", summary: "ok" }, [], care)).toMatchObject({ ok: false, error: "reviewRequired" });
    expect(await repo.transition(o.id, o.version, { type: "submit", summary: "ok" }, [], care)).toMatchObject({ ok: false, error: "evidenceRequired" });
    expect((await repo.order(o.id))?.status).toBe("inProgress");
  });
  it("trennt Daten pro Benutzer-Datenbank", async () => {
    val(await repo.createAsset(draft, care));
    const other = new LocalRepository(undefined, `iso${n++}`);
    expect(await other.assets()).toHaveLength(5);
    expect(await repo.assets()).toHaveLength(6);
  });
});
