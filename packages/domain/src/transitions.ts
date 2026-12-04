import type { Member, TaskStatus, WorkOrder } from "./schemas";

export type OrderAction =
  | { type: "assign"; ownerId: string }
  | { type: "start" }
  | { type: "block"; reason: string; /** «Wartet auf Firma»: wer und bis wann (freiwillig). */ contactId?: string | null; until?: string | null }
  | { type: "unblock" }
  | { type: "submit"; summary: string; evidencePhotoIds?: string[] }
  | { type: "complete"; summary?: string }
  | { type: "approve" }
  | { type: "reject"; reason: string }
  | { type: "reopen"; reason: string }
  | { type: "cancel"; reason: string };

export type TransitionError =
  | "invalidTransition"
  | "notAllowed"
  | "reasonRequired"
  | "summaryRequired"
  | "evidenceRequired"
  | "reviewRequired"
  | "independentReviewRequired"
  | "ownerInactive";

export type TransitionResult =
  | { ok: true; order: WorkOrder; from: TaskStatus; note: string | null }
  | { ok: false; error: TransitionError };

const fail = (error: TransitionError): TransitionResult => ({ ok: false, error });
const isLead = (m: Member) => m.role === "lead";
const filled = (s: string | undefined | null) => !!s && s.trim().length > 0;

/**
 * Reine Statusmaschine für Aufträge. Keine Seiteneffekte, keine Zeit, kein Speicher:
 * der Server (später) und der Client rechnen mit derselben Funktion.
 */
export function transitionOrder(order: WorkOrder, action: OrderAction, actor: Member): TransitionResult {
  const from = order.status;
  const isOwner = order.ownerId === actor.id;
  const critical = order.priority === "critical";
  if (!actor.active) return fail("notAllowed");
  const done = (patch: Partial<WorkOrder>, note: string | null = null): TransitionResult => ({
    ok: true,
    from,
    note,
    order: { ...order, ...patch },
  });

  switch (action.type) {
    case "assign": {
      if (from !== "open" && from !== "assigned") return fail("invalidTransition");
      const self = action.ownerId === actor.id;
      // Leitung weist zu; Hauswartung darf nur unzugewiesene Aufträge selbst übernehmen.
      if (!isLead(actor) && !(self && actor.role === "caretaker" && order.ownerId === null)) return fail("notAllowed");
      return done({ status: "assigned", ownerId: action.ownerId });
    }
    case "start":
      if (from !== "assigned") return fail("invalidTransition");
      if (!isOwner) return fail("notAllowed");
      return done({ status: "inProgress" });
    case "block":
      if (from !== "inProgress") return fail("invalidTransition");
      if (!isOwner && !isLead(actor)) return fail("notAllowed");
      if (!filled(action.reason)) return fail("reasonRequired");
      return done({ status: "blocked", blockedReason: action.reason.trim(), waitContactId: action.contactId ?? null, waitUntil: action.until ?? null }, action.reason.trim());
    case "unblock":
      if (from !== "blocked") return fail("invalidTransition");
      if (!isOwner && !isLead(actor)) return fail("notAllowed");
      return done({ status: "inProgress", blockedReason: null, waitContactId: null, waitUntil: null });
    case "submit": {
      if (from !== "inProgress") return fail("invalidTransition");
      if (!isOwner) return fail("notAllowed");
      if (!filled(action.summary)) return fail("summaryRequired");
      const evidence = [...order.evidencePhotoIds, ...(action.evidencePhotoIds ?? [])];
      if (critical && evidence.length === 0) return fail("evidenceRequired");
      return done({ status: "review", completionSummary: action.summary.trim(), evidencePhotoIds: evidence }, action.summary.trim());
    }
    case "complete":
      // Direkter Abschluss nur für nicht-kritische Aufträge.
      if (from !== "inProgress") return fail("invalidTransition");
      if (critical) return fail("reviewRequired");
      if (!isOwner && !isLead(actor)) return fail("notAllowed");
      if (!filled(action.summary)) return fail("summaryRequired");
      return done({ status: "completed", completionSummary: action.summary!.trim() }, action.summary!.trim());
    case "approve":
      if (from !== "review") return fail("invalidTransition");
      if (!isLead(actor)) return fail("notAllowed");
      // Kritische Fälle: Prüfung durch eine andere Person als die ausführende.
      if (critical && isOwner) return fail("independentReviewRequired");
      return done({ status: "completed", reviewedById: actor.id });
    case "reject":
      if (from !== "review") return fail("invalidTransition");
      if (!isLead(actor)) return fail("notAllowed");
      if (!filled(action.reason)) return fail("reasonRequired");
      return done({ status: "inProgress" }, action.reason.trim());
    case "reopen":
      if (from !== "completed") return fail("invalidTransition");
      if (!isLead(actor)) return fail("notAllowed");
      if (!filled(action.reason)) return fail("reasonRequired");
      return done({ status: "open", ownerId: null, reviewedById: null, completionSummary: null }, action.reason.trim());
    case "cancel":
      if (from === "completed" || from === "cancelled") return fail("invalidTransition");
      // Löschen per Wischen (ADR 0033): die Hauswartung darf offene und eigene Aufträge abbrechen, die Leitung alle
      if (!isLead(actor) && !(actor.role === "caretaker" && (from === "open" || isOwner))) return fail("notAllowed");
      if (!filled(action.reason)) return fail("reasonRequired");
      return done({ status: "cancelled", cancelReason: action.reason.trim(), waitContactId: null, waitUntil: null }, action.reason.trim());
  }
}

/** Welche Aktionen kann diese Person bei diesem Auftrag grundsätzlich auslösen? Für die UI. */
export function availableActions(order: WorkOrder, actor: Member): OrderAction["type"][] {
  const probes: OrderAction[] = [
    { type: "assign", ownerId: actor.id },
    { type: "start" },
    { type: "block", reason: "x" },
    { type: "unblock" },
    { type: "submit", summary: "x", evidencePhotoIds: ["x"] },
    { type: "complete", summary: "x" },
    { type: "approve" },
    { type: "reject", reason: "x" },
    { type: "reopen", reason: "x" },
    { type: "cancel", reason: "x" },
  ];
  return probes.filter((p) => transitionOrder(order, p, actor).ok).map((p) => p.type);
}
