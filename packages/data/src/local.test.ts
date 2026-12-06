import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import type { Member } from "@a-real/domain";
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
    expect(a.assetTag).toBe("INV-0006");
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

describe("Lager: Anschaffung und Nutzungsdauer", () => {
  it("speichert die Angaben mit Historie und Postausgang", async () => {
    const a = val(await repo.createAsset({ ...draft, acquiredYear: 2016, lifespanYears: 10 }, care));
    expect(a).toMatchObject({ acquiredYear: 2016, lifespanYears: 10 });
    const b = val(await repo.setAssetLife(a.id, a.version, { acquiredYear: 2018, lifespanYears: null }, care));
    expect(b).toMatchObject({ acquiredYear: 2018, lifespanYears: null, version: a.version + 1 });
    expect((await repo.assetEvents(a.id)).some((e) => e.type === "edited" && e.summary === "Anschaffung 2018")).toBe(true);
    expect((await repo.outbox()).some((o) => o.entityId === a.id && o.kind.endsWith("life"))).toBe(true);
  });
  it("schreibt nichts in die Historie, wenn sich nichts geändert hat", async () => {
    const a = val(await repo.createAsset({ ...draft, acquiredYear: 2010, lifespanYears: null }, care));
    const before = (await repo.assetEvents(a.id)).length;
    const same = val(await repo.setAssetLife(a.id, a.version, { acquiredYear: 2010, lifespanYears: null }, care));
    expect(same.version).toBe(a.version);
    expect((await repo.assetEvents(a.id)).length).toBe(before);
  });
  it("prüft Werte, Version und Recht", async () => {
    const a = val(await repo.createAsset(draft, care));
    expect(a.acquiredYear).toBeNull();
    expect(await repo.setAssetLife(a.id, a.version, { acquiredYear: 1900, lifespanYears: 10 }, care)).toMatchObject({ ok: false, error: "validation" });
    expect(await repo.setAssetLife(a.id, a.version, { acquiredYear: 2016, lifespanYears: 0 }, care)).toMatchObject({ ok: false, error: "validation" });
    expect(await repo.setAssetLife(a.id, a.version + 1, { acquiredYear: 2016, lifespanYears: 10 }, care)).toMatchObject({ ok: false, error: "conflict" });
    expect(await repo.setAssetLife(a.id, a.version, { acquiredYear: 2016, lifespanYears: 10 }, clean)).toMatchObject({ ok: false, error: "forbidden" });
  });
});

describe("Stammdaten bearbeiten", () => {
  it("ändert jedes Feld eines Objekts und nennt die Änderung in der Historie", async () => {
    const a = val(await repo.createAsset(draft, care));
    const patch = { name: a.name, category: a.category, locationId: a.locationId, serialNumber: null, manufacturer: null, notes: null, acquiredYear: null, lifespanYears: null };
    const b = val(await repo.editAsset(a.id, a.version, { ...patch, manufacturer: " Alder + Eisenhut ", serialNumber: "AE-77", notes: "Prüfbuch im Geräteraum" }, care));
    expect(b).toMatchObject({ manufacturer: "Alder + Eisenhut", serialNumber: "AE-77", notes: "Prüfbuch im Geräteraum", version: a.version + 1 });
    expect((await repo.assetEvents(a.id)).some((e) => e.type === "edited" && e.summary === "Seriennummer: AE-77 · Hersteller: Alder + Eisenhut · Notiz geändert")).toBe(true);
    const same = val(await repo.editAsset(b.id, b.version, { ...patch, manufacturer: "Alder + Eisenhut", serialNumber: "AE-77", notes: "Prüfbuch im Geräteraum" }, care));
    expect(same.version).toBe(b.version);
    const c = val(await repo.editAsset(b.id, b.version, { ...patch, name: "Barren neu", manufacturer: null, serialNumber: "AE-77", notes: "Prüfbuch im Geräteraum", locationId: "b04" }, care));
    expect(c).toMatchObject({ name: "Barren neu", manufacturer: null, locationId: "b04" });
    const ev = await repo.assetEvents(a.id);
    expect(ev.some((e) => e.type === "moved")).toBe(true);
    expect(ev.some((e) => e.summary === "Name: Barren neu · Hersteller entfernt")).toBe(true);
    expect(await repo.editAsset(c.id, c.version, { ...patch, name: " " }, care)).toMatchObject({ ok: false, error: "validation" });
    expect(await repo.editAsset(c.id, c.version, { ...patch, locationId: "gibt-es-nicht" }, care)).toMatchObject({ ok: false, error: "notFound" });
    expect(await repo.editAsset(c.id, c.version, patch, clean)).toMatchObject({ ok: false, error: "forbidden" });
  });
  it("korrigiert einen laufenden Auftrag; nur die Leitung, nicht nach dem Abschluss", async () => {
    const o = val(await repo.createOrder({ title: "Rasen mähen", locationId: "b04", assetId: null, priority: "normal", ownerId: null, dueAt: null, repeat: null }, lead));
    const patch = { title: o.title, locationId: o.locationId, priority: o.priority, dueAt: o.dueAt };
    expect(val(await repo.editOrder(o.id, o.version, patch, lead)).version).toBe(o.version);
    const p = val(await repo.editOrder(o.id, o.version, { ...patch, title: "Rasen mähen und Kanten schneiden", priority: "high", dueAt: "2026-12-10T16:00:00.000Z" }, lead));
    expect(p).toMatchObject({ title: "Rasen mähen und Kanten schneiden", priority: "high", dueAt: "2026-12-10T16:00:00.000Z", status: o.status });
    expect((await repo.orderEvents(o.id)).some((e) => e.action === "edited" && e.note === "Titel: Rasen mähen und Kanten schneiden · Dringlichkeit: Hoch · Termin geändert")).toBe(true);
    expect(await repo.editOrder(p.id, p.version, patch, care)).toMatchObject({ ok: false, error: "forbidden" });
    expect(await repo.editOrder(p.id, o.version, patch, lead)).toMatchObject({ ok: false, error: "conflict" });
    const done = val(await repo.transition(p.id, p.version, { type: "cancel", reason: "Schnee" }, [], lead));
    expect(await repo.editOrder(done.id, done.version, patch, lead)).toMatchObject({ ok: false, error: "invalidTransition" });
  });
});

describe("Firma mit Kontaktperson", () => {
  it("speichert, ändert und entfernt die Kontaktperson", async () => {
    const draft = { name: "Storen Muster AG", trade: "Storen", person: " Reto Muster ", phone: "071 000 00 44", email: null, note: null, locationIds: [] };
    const c = val(await repo.createContact(draft, lead));
    expect(c.person).toBe("Reto Muster");
    const d = val(await repo.updateContact(c.id, c.version, { ...draft, person: "Anna Beispiel" }, false, lead));
    expect(d.person).toBe("Anna Beispiel");
    expect(val(await repo.updateContact(d.id, d.version, { ...draft, person: null }, false, lead)).person).toBeNull();
    const plain = val(await repo.createContact({ ...draft, name: "Ohne Person GmbH", person: null }, lead));
    expect("person" in plain).toBe(false);
  });
});

describe("Art der Meldung", () => {
  it("speichert die Art und verlangt bei «Gefahr» die Gefahrenmeldung", async () => {
    const { issue, order } = val(await repo.createIssue({ locationId: "b04-gr", assetId: null, description: "Verschmutzt", hazard: false, kind: "dirty" }, [], clean));
    expect(issue.kind).toBe("dirty");
    expect(order).toBeNull();
    expect(await repo.createIssue({ locationId: "b04-gr", assetId: null, description: "Gefahr", hazard: false, kind: "hazard" }, [], clean)).toMatchObject({ ok: false, error: "validation" });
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

describe("Standort-Onboarding", () => {
  const site = {
    name: "Schulanlage Nord", code: "NOR", address: "St. Gallerstrasse 58, 9325 Roggwil TG", point: { lat: 47.5, lon: 9.397 },
    buildings: [{ key: "g1", name: "Schulhaus Nord", code: "N01", egid: "643972", point: { lat: 47.5, lon: 9.397 }, addresses: ["St. Gallerstrasse 58, 9325 Roggwil TG"], geoSource: "gwr" as const }],
    zones: [{ key: "z1", name: "Pausenplatz Nord", code: "NZ1" }],
  };
  it("legt Standort, Gebäude mit EGID und Zone an und schreibt den Postausgang", async () => {
    const r = val(await repo.createSite(site, lead));
    expect(r.site).toMatchObject({ type: "site", parentId: null, geoSource: "gwr" });
    expect(r.children.map((c) => [c.type, c.parentId, c.egid])).toEqual([["building", r.site.id, "643972"], ["zone", r.site.id, null]]);
    expect(r.children[0]!.geoRetrievedAt).toBeTruthy();
    expect((await repo.locations()).filter((l) => l.parentId === r.site.id)).toHaveLength(2);
    expect((await repo.outbox()).find((o) => o.kind === "site.create")?.touched.filter((t) => t.startsWith("location:"))).toHaveLength(3);
  });
  it("nur die Leitung darf Standorte einrichten", async () => {
    expect(await repo.createSite(site, care)).toMatchObject({ ok: false, error: "forbidden" });
  });
  it("schreibt bei Fehlern nichts und meldet alle Probleme", async () => {
    const before = (await repo.locations()).length;
    const r = await repo.createSite({ ...site, code: "ROG", zones: [{ key: "z1", name: "Platz", code: "B01" }] }, lead);
    expect(r).toMatchObject({ ok: false, error: "validation" });
    if (!r.ok) expect(r.problems?.length).toBe(2);
    expect((await repo.locations()).length).toBe(before);
    val(await repo.createSite(site, lead));
    expect(await repo.createSite({ ...site, code: "NO2", buildings: [{ ...site.buildings[0]!, code: "N09" }], zones: [] }, lead)).toMatchObject({ ok: false, error: "validation" });
  });
});

describe("Migration v1 → v2", () => {
  it("ergänzt bestehende Standorte um die neuen Felder, ohne Daten zu verlieren", async () => {
    const { openDB } = await import("idb");
    const name = "a-real:org-mig:u";
    const v1 = await openDB(name, 1, { upgrade(db) { for (const s of ["org", "members", "locations", "assets", "assetEvents", "issues", "orders", "orderEvents", "photos"]) db.createObjectStore(s, { keyPath: "id" }); db.createObjectStore("outbox", { keyPath: "clientOperationId" }); db.createObjectStore("meta"); } });
    await v1.put("locations", { id: "l1", orgId: "org-mig", parentId: null, type: "site", name: "Alt", code: "ALT", archivedAt: null, createdAt: "", updatedAt: "", version: 3 });
    v1.close();
    const r = new LocalRepository("org-mig", "u");
    const [l] = await r.locations();
    expect(l).toMatchObject({ id: "l1", name: "Alt", version: 3, egid: null, point: null, addresses: [], geoSource: null });
  });
});

describe("Auftrag direkt anlegen", () => {
  it("Leitung legt einen Auftrag an, mit Verlauf und Postausgang", async () => {
    const o = val(await repo.createOrder({ title: " Winterdienst ", locationId: "z01", assetId: null, priority: "high", ownerId: care.id, dueAt: "2026-11-26T05:00:00.000Z" }, lead));
    expect(o).toMatchObject({ title: "Winterdienst", status: "assigned", priority: "high", sourceIssueId: null });
    expect((await repo.orderEvents(o.id))[0]?.action).toBe("created");
    expect((await repo.outbox()).some((x) => x.entityId === o.id)).toBe(true);
  });
  it("prüft Rechte, Titel und Ort", async () => {
    const d = { title: "X", locationId: "z01", assetId: null, priority: "normal" as const, ownerId: null, dueAt: null };
    expect(await repo.createOrder(d, care)).toMatchObject({ ok: false, error: "forbidden" });
    expect(await repo.createOrder({ ...d, title: " " }, lead)).toMatchObject({ ok: false, error: "validation" });
    expect(await repo.createOrder({ ...d, locationId: "nope" }, lead)).toMatchObject({ ok: false, error: "notFound" });
  });
});

describe("Zustand beurteilen", () => {
  it("setzt Zustand, Datum, Historie und Postausgang", async () => {
    const a = val(await repo.createAsset({ ...draft, condition: "unknown" }, care));
    const b = val(await repo.assessAsset(a.id, a.version, "poor", " Gurt ausgefranst ", care));
    expect(b.condition).toBe("poor");
    expect(b.assessedAt).not.toBeNull();
    expect((await repo.assetEvents(a.id)).find((e) => e.type === "conditionChanged")?.summary).toBe("Zustand: Mangelhaft · Gurt ausgefranst");
    expect((await repo.outbox()).some((o) => o.kind === "asset.assess" && o.entityId === a.id)).toBe(true);
  });
  it("verweigert Reinigung und veraltete Stände", async () => {
    const a = val(await repo.createAsset(draft, care));
    expect((await repo.assessAsset(a.id, a.version, "good", null, clean)).ok).toBe(false);
    val(await repo.assessAsset(a.id, a.version, "fair", null, care));
    const stale = await repo.assessAsset(a.id, a.version, "good", null, care);
    expect(stale.ok ? null : stale.error).toBe("conflict");
  });
});

describe("Meldung schliessen", () => {
  it("nur die Leitung, nur mit Begründung, nur offene Meldungen", async () => {
    const issue = (await repo.issues()).find((i) => i.status === "new")!;
    expect((await repo.dismissIssue(issue.id, "doppelt", care)).ok).toBe(false);
    const empty = await repo.dismissIssue(issue.id, "  ", lead);
    expect(empty.ok ? null : empty.error).toBe("reasonRequired");
    const done = val(await repo.dismissIssue(issue.id, "Doppelt erfasst", lead));
    expect(done.status).toBe("dismissed");
    expect(done.dismissReason).toBe("Doppelt erfasst");
    expect((await repo.dismissIssue(issue.id, "nochmals", lead)).ok).toBe(false);
  });
});

describe("Kontrollen", () => {
  it("Demo hat fällige Kontrollen, sortiert nach Fälligkeit", async () => {
    const plans = await repo.controlPlans();
    expect(plans.length).toBeGreaterThanOrEqual(6);
    expect(plans[0]!.nextDueAt <= plans[1]!.nextDueAt).toBe(true);
  });
  it("Durchgang macht aus Mängeln Aufträge (kritisch wo markiert) und setzt die nächste Fälligkeit", async () => {
    const plan = (await repo.controlPlans()).find((p) => p.kind === "playground")!;
    const before = (await repo.controlRuns(plan.id)).length;
    const results = plan.items.map((it, i) => ({ itemId: it.id, result: i === 0 ? "defect" as const : i === 3 ? "defect" as const : "ok" as const, note: i === 0 ? "Glasscherben beim Rutschbahnende" : i === 3 ? "Netz am Kletterturm eingerissen" : null, photos: [] }));
    const { run, orders } = val(await repo.completeControl(plan.id, plan.version, results, care));
    expect(orders.map((o) => o.priority)).toEqual(["critical", "high"]);
    expect(run.defectOrderIds).toHaveLength(2);
    const after = (await repo.controlPlan(plan.id))!;
    expect(after.lastRunAt).toBe(run.finishedAt);
    expect(new Date(after.nextDueAt) > new Date()).toBe(true);
    expect((await repo.controlRuns(plan.id))).toHaveLength(before + 1);
    expect((await repo.outbox()).some((o) => o.touched.some((t) => t.startsWith("controlRun:")))).toBe(true);
    const stale = await repo.completeControl(plan.id, plan.version, results, care);
    expect(stale.ok ? null : stale.error).toBe("conflict");
  });
  it("Rechte und Mängel mit Notiz; Unbeantwortetes wird als «offen» festgehalten", async () => {
    const plan = (await repo.controlPlans()).find((p) => p.items.length > 1 && p.items.every((i) => i.type !== "number"))!;
    const all = plan.items.map((it) => ({ itemId: it.id, result: "ok" as const, note: null, photos: [] }));
    expect((await repo.completeControl(plan.id, plan.version, all, clean)).ok).toBe(false);
    expect((await repo.completeControl(plan.id, plan.version, all.map((r, i) => (i ? r : { ...r, result: "defect" as const })), care)).ok).toBe(false);
    const { run } = val(await repo.completeControl(plan.id, plan.version, all.slice(0, 1), care, { note: "Rest morgen", minutes: 20 }));
    expect(run.results.filter((r) => r.result === "open")).toHaveLength(plan.items.length - 1);
    expect(run).toMatchObject({ note: "Rest morgen", minutes: 20 });
  });
  it("Reinigungsnachweis: die Reinigung bestätigt Reinigungsarbeit, auch mehrmals am Tag, sonst nichts", async () => {
    const draft = { name: "Reinigung WC Halle", kind: "cleaning" as const, locationId: "b04-gr", intervalDays: 1, items: [{ id: "r1", text: "Boden, WC und Lavabo gereinigt" }, { id: "r2", text: "Papier aufgefüllt" }], firstDueAt: new Date().toISOString() };
    const p = val(await repo.createControlPlan(draft, lead));
    expect(p.kind).toBe("cleaning");
    const ok = (plan: typeof p) => plan.items.map((it) => ({ itemId: it.id, result: "ok" as const, note: null, photos: [] }));
    const first = val(await repo.completeControl(p.id, p.version, ok(p), clean));
    expect(first.run.actorId).toBe(clean.id);
    const again = (await repo.allControlPlans()).find((x) => x.id === p.id)!;
    expect((await repo.completeControl(again.id, again.version, ok(again), clean)).ok).toBe(true);
    expect((await repo.controlRuns(p.id))).toHaveLength(2);
    const other = (await repo.controlPlans()).find((x) => x.kind !== "cleaning")!;
    expect(await repo.completeControl(other.id, other.version, [], clean)).toMatchObject({ ok: false, error: "forbidden" });
  });
  it("nur die Leitung legt Pläne an", async () => {
    const draft = { name: "Werkraum Maschinen", kind: "technical" as const, locationId: "b01-werk", intervalDays: 30, items: [{ id: "x1", text: "Not-Aus funktioniert" }], firstDueAt: new Date().toISOString() };
    expect((await repo.createControlPlan(draft, care)).ok).toBe(false);
    const p = val(await repo.createControlPlan(draft, lead));
    expect((await repo.controlPlans()).some((x) => x.id === p.id)).toBe(true);
  });
});

describe("Version 0.9: Rufnamen und Tagesende", () => {
  it("setzt Rufnamen bereinigt, mit Version und Postausgang", async () => {
    const l = (await repo.locations()).find((x) => x.id === "b04-h2")!;
    const next = val(await repo.setLocationAliases(l.id, l.version, [" Halle zwei ", "halle zwei", "Halle 2"], care));
    expect(next.aliases).toEqual(["Halle zwei"]);
    expect(next.version).toBe(l.version + 1);
    expect((await repo.outbox()).some((o) => o.entityId === l.id && o.kind === "location.aliases")).toBe(true);
    expect(await repo.setLocationAliases(l.id, l.version, ["x"], care)).toMatchObject({ ok: false, error: "conflict" });
    expect(await repo.setLocationAliases(l.id, next.version, ["x"], clean)).toMatchObject({ ok: false, error: "forbidden" });
  });
  it("Demo kennt Rufnamen und eine zweite Hauswartin", async () => {
    expect((await repo.locations()).find((x) => x.id === "b01")?.aliases).toEqual(["Altbau"]);
    expect((await repo.members()).filter((m) => m.role === "caretaker")).toHaveLength(2);
  });
  it("Tagesende nur durch die Leitung und nur im Format HH:MM", async () => {
    expect(val(await repo.updateOrg({ dayEnd: "15:30" }, lead)).dayEnd).toBe("15:30");
    expect((await repo.org()).dayEnd).toBe("15:30");
    expect(await repo.updateOrg({ dayEnd: "15:30" }, care)).toMatchObject({ ok: false, error: "forbidden" });
    expect(await repo.updateOrg({ dayEnd: "25:00" }, lead)).toMatchObject({ ok: false, error: "validation" });
  });
});

describe("Version 1.1: Der ganze Tag", () => {
  it("Demo hat Runden, Zählerstände, Firmen, Material und einen wiederkehrenden Auftrag", async () => {
    const plans = await repo.controlPlans();
    expect(plans.map((p) => p.kind)).toEqual(expect.arrayContaining(["rounds", "meter"]));
    expect((await repo.contacts()).length).toBe(3);
    expect((await repo.stockItems()).length).toBe(4);
    // 1.3: Aufträge mit «Wiederholen» sind wiederkehrende Arbeit geworden (ADR 0026)
    expect((await repo.order("w-abfall"))?.repeat).toBeNull();
    expect((await repo.controlPlan("r-w-abfall"))).toMatchObject({ kind: "work", items: [], schedule: { unit: "week", every: 1 }, ownerId: "m-care" });
  });
  it("Wiederholen: Abschluss legt genau einen Nachfolger an, gleiche Person, späterer Termin", async () => {
    const o = val(await repo.createOrder({ title: "Rasen mähen", locationId: "z01", assetId: null, priority: "normal", ownerId: care.id, dueAt: "2026-12-07T16:00:00.000Z", repeat: { unit: "week", every: 1 } }, lead));
    const s = val(await repo.transition(o.id, o.version, { type: "start" }, [], care));
    val(await repo.transition(o.id, s.version, { type: "complete", summary: "Gemäht" }, [], care));
    const next = (await repo.orders()).filter((x) => x.repeatOf === o.id);
    expect(next).toHaveLength(1);
    expect(next[0]).toMatchObject({ ownerId: care.id, status: "assigned", title: "Rasen mähen" });
    expect(new Date(next[0]!.dueAt!) > new Date()).toBe(true);
  });
  it("Zählerstände: Zahl ist Pflicht und wird mit dem Durchgang gespeichert", async () => {
    const plan = (await repo.controlPlans()).find((p) => p.kind === "meter")!;
    const missing = plan.items.map((it) => ({ itemId: it.id, result: "ok" as const, note: null, photos: [] }));
    expect(await repo.completeControl(plan.id, plan.version, missing, care)).toMatchObject({ ok: false, error: "validation" });
    const full = plan.items.map((it, i) => ({ itemId: it.id, result: "ok" as const, note: null, photos: [], value: 1000 * (i + 1) }));
    const { run } = val(await repo.completeControl(plan.id, plan.version, full, care));
    expect(run.results.map((r) => r.value)).toEqual([1000, 2000, 3000]);
  });
  it("Wartet auf Firma: Firma und Datum am Auftrag, beim Weiterarbeiten wieder leer", async () => {
    const o = (await repo.order("w3"))!;
    const b = val(await repo.transition(o.id, o.version, { type: "block", reason: "Wartet auf Haustechnik", contactId: "c-heizung", until: "2026-12-04T16:00:00.000Z" }, [], lead));
    expect(b).toMatchObject({ status: "blocked", waitContactId: "c-heizung", waitUntil: "2026-12-04T16:00:00.000Z" });
    const u = val(await repo.transition(o.id, b.version, { type: "unblock" }, [], lead));
    expect(u).toMatchObject({ waitContactId: null, waitUntil: null });
  });
  it("Lager: Entnahme, Zugang, Zählen; Reinigung darf entnehmen, aber nicht zählen", async () => {
    const i = (await repo.stockItems()).find((x) => x.id === "s-wc")!;
    const a = val(await repo.moveStock(i.id, "take", 4, null, clean));
    expect(a.quantity).toBe(20);
    expect(await repo.countStock(i.id, a.version, 18, clean)).toMatchObject({ ok: false, error: "forbidden" });
    const c = val(await repo.countStock(i.id, a.version, 18, care));
    expect(c.quantity).toBe(18);
    expect((await repo.stockMovements(i.id)).map((m) => m.reason)).toEqual(expect.arrayContaining(["take", "count"]));
  });
  it("Übergabe: offene Aufträge gehen an die Vertretung", async () => {
    const before = (await repo.orders()).filter((o) => o.ownerId === care.id && ["assigned", "inProgress", "blocked"].includes(o.status));
    expect(before.length).toBeGreaterThan(0);
    const ab = val(await repo.createAbsence({ memberId: care.id, deputyId: lead.id, startsAt: new Date().toISOString(), endsAt: new Date(Date.now() + 7 * 86_400_000).toISOString(), note: null }, lead));
    expect(ab.orderIds.sort()).toEqual(before.map((o) => o.id).sort());
    for (const id of ab.orderIds) expect((await repo.order(id))?.ownerId).toBe(lead.id);
    expect(await repo.createAbsence({ memberId: care.id, deputyId: care.id, startsAt: new Date().toISOString(), endsAt: new Date(Date.now() + 1000).toISOString(), note: null }, lead)).toMatchObject({ ok: false, error: "validation" });
  });
});

describe("Areal verwalten", () => {
  it("Raum anlegen, umbenennen, verschieben; Codes bleiben eindeutig", async () => {
    const r = val(await repo.createLocation({ parentId: "b02", type: "room", name: "Zimmer 199", code: "B02-199" }, care));
    expect(r).toMatchObject({ parentId: "b02", type: "room", geoSource: null });
    expect(await repo.createLocation({ parentId: "b02", type: "room", name: "Doppelt", code: "b02-199" }, care)).toMatchObject({ ok: false, error: "validation" });
    const moved = val(await repo.updateLocation(r.id, r.version, { parentId: "b01", name: "Werkraum" }, care));
    expect(moved).toMatchObject({ parentId: "b01", name: "Werkraum" });
  });
  it("Gebäude nur durch die Leitung; Raum kann nicht direkt ans Areal", async () => {
    expect(await repo.createLocation({ parentId: "site", type: "building", name: "Pavillon", code: "B05" }, care)).toMatchObject({ ok: false, error: "forbidden" });
    expect(await repo.createLocation({ parentId: "site", type: "room", name: "X", code: "X1" }, lead)).toMatchObject({ ok: false, error: "validation" });
    const b = val(await repo.createLocation({ parentId: "site", type: "building", name: "Pavillon", code: "B05", point: { lat: 47.5, lon: 9.39 }, addresses: ["Musterweg 1, 9325 Roggwil"] }, lead));
    expect(b).toMatchObject({ geoSource: "manual", point: { lat: 47.5, lon: 9.39 } });
  });
  it("Archivieren nur ohne Offenes, mit Grund", async () => {
    const b04 = (await repo.locations()).find((l) => l.id === "b04")!;
    const res = await repo.updateLocation(b04.id, b04.version, { archived: true }, lead);
    expect(res).toMatchObject({ ok: false, error: "validation" });
    expect(res.ok ? "" : res.message).toMatch(/Zuerst verschieben/);
    const leer = val(await repo.createLocation({ parentId: "b01", type: "room", name: "Abstellraum", code: "B01-AR" }, care));
    expect(val(await repo.updateLocation(leer.id, leer.version, { archived: true }, care)).archivedAt).not.toBeNull();
  });
  it("Adresse und Lage des Areals ändern", async () => {
    const site = (await repo.locations()).find((l) => l.type === "site")!;
    const s = val(await repo.updateLocation(site.id, site.version, { addresses: ["St. Gallerstrasse 58, 9325 Roggwil"], point: { lat: 47.5002, lon: 9.3972 } }, lead));
    expect(s).toMatchObject({ addresses: ["St. Gallerstrasse 58, 9325 Roggwil"], point: { lat: 47.5002, lon: 9.3972 } });
    expect(await repo.updateLocation(site.id, s.version, { name: "Neu" }, care)).toMatchObject({ ok: false, error: "forbidden" });
  });
});

describe("Wiederkehrende Arbeit (1.3)", () => {
  const draft = (over: Partial<import("@a-real/domain").ControlPlanDraft> = {}) => ({
    name: "Hecke schneiden", kind: "work" as const, locationId: "z01", intervalDays: 30, items: [], firstDueAt: "2026-12-14T08:00:00.000Z",
    schedule: { unit: "month" as const, every: 2, seasonFrom: 4, seasonTo: 10 }, estimateMinutes: 120, ownerId: null, assetId: null, ...over,
  });
  it("ohne Checkliste anlegen; Saison verschiebt die erste Fälligkeit in den April", async () => {
    const p = val(await repo.createControlPlan(draft(), lead));
    expect(p).toMatchObject({ kind: "work", intervalDays: 60, estimateMinutes: 120 });
    expect(new Date(p.nextDueAt).getMonth()).toBe(3);
  });
  it("Erledigen ohne Checkliste legt einen Durchgang an und rückt im Rhythmus weiter", async () => {
    const p = val(await repo.createControlPlan(draft({ schedule: { unit: "week", every: 1 }, firstDueAt: "2026-12-01T07:00:00.000Z" }), lead));
    const { run } = val(await repo.completeControl(p.id, p.version, [], care));
    expect(run.results).toEqual([]);
    const next = (await repo.controlPlan(p.id))!;
    expect(new Date(next.nextDueAt) > new Date()).toBe(true);
    expect(new Date(next.nextDueAt).getDay()).toBe(new Date("2026-12-01T07:00:00.000Z").getDay());
  });
  it("Aussetzen bis: nächster Termin nach der Pause; nur die Leitung", async () => {
    const p = val(await repo.createControlPlan(draft({ schedule: { unit: "week", every: 1 }, firstDueAt: "2026-12-22T07:00:00.000Z" }), lead));
    expect((await repo.pauseControlPlan(p.id, p.version, "2027-01-05T00:00:00.000Z", care)).ok).toBe(false);
    const q = val(await repo.pauseControlPlan(p.id, p.version, "2027-01-05T00:00:00.000Z", lead));
    expect(q.pausedUntil).toBe("2027-01-05T00:00:00.000Z");
    expect(new Date(q.nextDueAt) >= new Date("2027-01-05T00:00:00.000Z")).toBe(true);
  });
  it("ändern und beenden", async () => {
    const p = val(await repo.createControlPlan(draft(), lead));
    const u = val(await repo.updateControlPlan(p.id, p.version, draft({ name: "Hecke und Sträucher", ownerId: "m-care" }), false, lead));
    expect(u).toMatchObject({ name: "Hecke und Sträucher", ownerId: "m-care", active: false });
    expect((await repo.controlPlans()).some((x) => x.id === p.id)).toBe(false);
  });
});

describe("Start 1.4 (ADR 0028)", () => {
  it("Demo kennt Adresse, Lage und die Orte nach Luftbild", async () => {
    const locs = await repo.locations();
    const site = locs.find((l) => l.id === "site")!;
    expect(site.addresses[0]).toBe("St. Gallerstrasse 58, 9325 Roggwil TG");
    expect(site.point).toEqual({ lat: 47.5014, lon: 9.39703 });
    expect(locs.filter((l) => l.type === "zone").map((l) => l.name)).toEqual(expect.arrayContaining(["Pausenplatz", "Allwetterplatz", "Spielplatz & Sandkasten", "Innenhof", "Parkplätze"]));
    expect((await repo.controlPlans()).find((p) => p.id === "k-spiel")?.locationId).toBe("z04");
  });
  it("Absprünge: nur die Leitung, nur beim Areal, nur https", async () => {
    const site = (await repo.locations()).find((l) => l.id === "site")!;
    const links = [{ title: "Heizung", url: "https://heizung.example.ch/anlage" }];
    expect(await repo.updateLocation("site", site.version, { links }, care)).toMatchObject({ ok: false, error: "forbidden" });
    expect(await repo.updateLocation("site", site.version, { links: [{ title: "X", url: "javascript:alert(1)" }] }, lead)).toMatchObject({ ok: false, error: "validation" });
    expect(await repo.updateLocation("site", site.version, { links: [{ title: "X", url: "http://unsicher.ch" }] }, lead)).toMatchObject({ ok: false, error: "validation" });
    const saved = val(await repo.updateLocation("site", site.version, { links }, lead));
    expect(saved.links).toEqual(links);
    const b01 = (await repo.locations()).find((l) => l.id === "b01")!;
    expect(await repo.updateLocation("b01", b01.version, { links }, lead)).toMatchObject({ ok: false, error: "validation" });
  });
});

describe("Anlässe und Löschen per Wischen (ADR 0033)", () => {
  const draft = { title: "Training", kind: "rental" as const, locationId: "b04", startsAt: "2026-12-08T18:00:00.000Z", endsAt: "2026-12-08T20:00:00.000Z", organizer: "STV", note: null };
  it("Hauswartung erfasst, ändert und löscht einen Anlass", async () => {
    const ev = val(await repo.createEvent(draft, care));
    expect((await repo.events()).some((e) => e.id === ev.id)).toBe(true);
    const ch = val(await repo.updateEvent(ev.id, ev.version, { ...draft, title: "Training Unihockey" }, care));
    expect(ch.title).toBe("Training Unihockey");
    val(await repo.deleteEvent(ch.id, ch.version, care));
    expect((await repo.events()).some((e) => e.id === ev.id)).toBe(false);
  });
  it("Ende vor Beginn wird abgelehnt", async () => {
    expect(await repo.createEvent({ ...draft, endsAt: "2026-12-08T17:00:00.000Z" }, care)).toMatchObject({ ok: false, error: "validation" });
  });
  it("Demo zeigt Anlässe der nächsten Tage", async () => {
    expect((await repo.events()).length).toBeGreaterThanOrEqual(4);
  });
  it("Hauswartung bricht offene Aufträge ab, fremde zugewiesene nicht", async () => {
    const orders = await repo.orders();
    const open = orders.find((o) => o.status === "open")!;
    expect(await repo.transition(open.id, open.version, { type: "cancel", reason: "Gelöscht" }, [], care)).toMatchObject({ ok: true });
    const foreign = orders.find((o) => o.status === "assigned" && o.ownerId && o.ownerId !== care.id);
    if (foreign) expect(await repo.transition(foreign.id, foreign.version, { type: "cancel", reason: "Gelöscht" }, [], care)).toMatchObject({ ok: false });
  });
});
