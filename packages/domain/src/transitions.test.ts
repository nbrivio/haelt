import { describe, expect, it } from "vitest";
import { availableActions, can, transitionOrder, type Member, type WorkOrder } from "./index";

const t = "2026-11-24T08:00:00.000Z";
const member = (id: string, role: Member["role"], active = true): Member => ({
  id, orgId: "o1", createdAt: t, updatedAt: t, version: 0, displayName: id, role, active,
});
const lead = member("lead", "lead");
const lead2 = member("lead2", "lead");
const anna = member("anna", "caretaker");
const ben = member("ben", "caretaker");
const clean = member("clean", "cleaning");

const order = (patch: Partial<WorkOrder> = {}): WorkOrder => ({
  id: "w1", orgId: "o1", createdAt: t, updatedAt: t, version: 0, sourceIssueId: null, locationId: "l1", assetId: null,
  title: "Test", priority: "normal", status: "open", ownerId: null, dueAt: null, blockedReason: null,
  completionSummary: null, evidencePhotoIds: [], reviewedById: null, cancelReason: null, ...patch,
});
const must = (r: ReturnType<typeof transitionOrder>) => {
  if (!r.ok) throw new Error(r.error);
  return r.order;
};

describe("Auftrag: normaler Ablauf", () => {
  it("läuft von offen bis erledigt über die Prüfung", () => {
    let o = must(transitionOrder(order(), { type: "assign", ownerId: anna.id }, lead));
    expect(o.status).toBe("assigned");
    o = must(transitionOrder(o, { type: "start" }, anna));
    o = must(transitionOrder(o, { type: "submit", summary: "Rolle ersetzt" }, anna));
    expect(o.status).toBe("review");
    o = must(transitionOrder(o, { type: "approve" }, lead));
    expect(o.status).toBe("completed");
    expect(o.reviewedById).toBe(lead.id);
  });

  it("erlaubt direkten Abschluss nur mit Zusammenfassung", () => {
    const o = order({ status: "inProgress", ownerId: anna.id });
    expect(transitionOrder(o, { type: "complete" }, anna)).toEqual({ ok: false, error: "summaryRequired" });
    expect(must(transitionOrder(o, { type: "complete", summary: "Erledigt" }, anna)).status).toBe("completed");
  });

  it("blockiert und setzt fort", () => {
    const o = order({ status: "inProgress", ownerId: anna.id });
    expect(transitionOrder(o, { type: "block", reason: " " }, anna)).toEqual({ ok: false, error: "reasonRequired" });
    const b = must(transitionOrder(o, { type: "block", reason: "Ersatzteil fehlt" }, anna));
    expect(b.blockedReason).toBe("Ersatzteil fehlt");
    expect(must(transitionOrder(b, { type: "unblock" }, anna)).blockedReason).toBeNull();
  });
});

describe("Auftrag: Rechte", () => {
  it("Hauswartung übernimmt nur Unzugewiesenes für sich selbst", () => {
    expect(must(transitionOrder(order(), { type: "assign", ownerId: anna.id }, anna)).ownerId).toBe(anna.id);
    expect(transitionOrder(order(), { type: "assign", ownerId: ben.id }, anna).ok).toBe(false);
    expect(transitionOrder(order({ status: "assigned", ownerId: ben.id }), { type: "assign", ownerId: anna.id }, anna).ok).toBe(false);
  });
  it("Reinigung kann sich nichts selbst zuweisen", () => {
    expect(transitionOrder(order(), { type: "assign", ownerId: clean.id }, clean).ok).toBe(false);
  });
  it("nur die verantwortliche Person startet", () => {
    expect(transitionOrder(order({ status: "assigned", ownerId: anna.id }), { type: "start" }, ben)).toEqual({ ok: false, error: "notAllowed" });
  });
  it("inaktive Personen können nichts auslösen", () => {
    expect(transitionOrder(order(), { type: "assign", ownerId: "x" }, member("x", "lead", false)).ok).toBe(false);
  });
  it("Abbruch: Leitung immer, Hauswartung nur offene oder eigene (ADR 0033); Wiedereröffnung nur Leitung", () => {
    expect(transitionOrder(order(), { type: "cancel", reason: "Doppelt" }, anna).ok).toBe(true);
    expect(transitionOrder(order({ status: "assigned", ownerId: "jemand" }), { type: "cancel", reason: "Doppelt" }, anna).ok).toBe(false);
    expect(transitionOrder(order({ status: "assigned", ownerId: anna.id }), { type: "cancel", reason: "Doppelt" }, anna).ok).toBe(true);
    expect(transitionOrder(order(), { type: "cancel", reason: "Doppelt" }, clean).ok).toBe(false);
    expect(transitionOrder(order(), { type: "cancel", reason: "" }, lead)).toEqual({ ok: false, error: "reasonRequired" });
    expect(must(transitionOrder(order(), { type: "cancel", reason: "Doppelt" }, lead)).status).toBe("cancelled");
    const re = must(transitionOrder(order({ status: "completed", ownerId: anna.id }), { type: "reopen", reason: "Wieder defekt" }, lead));
    expect(re.status).toBe("open");
    expect(re.ownerId).toBeNull();
  });
});

describe("Auftrag: kritische Fälle", () => {
  const crit = order({ priority: "critical", status: "inProgress", ownerId: anna.id });
  it("kein direkter Abschluss", () => {
    expect(transitionOrder(crit, { type: "complete", summary: "ok" }, anna)).toEqual({ ok: false, error: "reviewRequired" });
    expect(transitionOrder(crit, { type: "complete", summary: "ok" }, lead)).toEqual({ ok: false, error: "reviewRequired" });
  });
  it("verlangt ein Foto als Nachweis", () => {
    expect(transitionOrder(crit, { type: "submit", summary: "Verankerung ersetzt" }, anna)).toEqual({ ok: false, error: "evidenceRequired" });
    expect(must(transitionOrder(crit, { type: "submit", summary: "Verankerung ersetzt", evidencePhotoIds: ["p1"] }, anna)).status).toBe("review");
  });
  it("verlangt eine unabhängige Prüfung", () => {
    const own = order({ priority: "critical", status: "review", ownerId: lead.id, evidencePhotoIds: ["p1"] });
    expect(transitionOrder(own, { type: "approve" }, lead)).toEqual({ ok: false, error: "independentReviewRequired" });
    expect(must(transitionOrder(own, { type: "approve" }, lead2)).status).toBe("completed");
  });
});

describe("Ungültige Übergänge und UI-Aktionen", () => {
  it("lehnt Sprünge ab", () => {
    expect(transitionOrder(order(), { type: "start" }, anna)).toEqual({ ok: false, error: "invalidTransition" });
    expect(transitionOrder(order({ status: "completed" }), { type: "cancel", reason: "x" }, lead)).toEqual({ ok: false, error: "invalidTransition" });
    expect(transitionOrder(order({ status: "cancelled" }), { type: "assign", ownerId: anna.id }, lead).ok).toBe(false);
  });
  it("listet nur mögliche Aktionen", () => {
    expect(availableActions(order(), anna)).toEqual(["assign", "cancel"]);
    expect(availableActions(order(), clean)).toEqual([]);
    expect(availableActions(order({ status: "review", ownerId: anna.id }), lead)).toEqual(["approve", "reject", "cancel"]);
  });
  it("Rechte sind standardmässig verweigert", () => {
    expect(can("cleaning", "asset.create")).toBe(false);
    expect(can("cleaning", "issue.create")).toBe(true);
    expect(can("caretaker", "issue.triage")).toBe(false);
    // @ts-expect-error unbekanntes Recht
    expect(can("lead", "does.not.exist")).toBe(false);
  });
});
