import type { Condition, IssueKind, IssueStatus, Priority, Role, TaskStatus, LocationType } from "./schemas";
import type { OrderAction, TransitionError } from "./transitions";

export const statusLabel: Record<TaskStatus, string> = {
  open: "Offen", assigned: "Zugewiesen", inProgress: "In Arbeit", blocked: "Blockiert",
  review: "Zur Prüfung", completed: "Erledigt", cancelled: "Abgebrochen",
};
export const priorityLabel: Record<Priority, string> = { low: "Tief", normal: "Normal", high: "Hoch", critical: "Kritisch" };
export const conditionLabel: Record<Condition, string> = {
  unknown: "Nicht geprüft", good: "Gut", fair: "Befriedigend", poor: "Mangelhaft", unsafe: "Unsicher",
};
export const roleLabel: Record<Role, string> = { lead: "Leitung Hauswartung", caretaker: "Hauswartung", cleaning: "Reinigung" };
export const issueStatusLabel: Record<IssueStatus, string> = {
  new: "Neu", triaged: "Gesichtet", linked: "Auftrag erstellt", resolved: "Erledigt", dismissed: "Abgelehnt",
};
export const issueKindLabel: Record<IssueKind, string> = { defect: "Defekt", dirty: "Verschmutzt", missing: "Fehlt etwas", hazard: "Gefahr" };
export const locationTypeLabel: Record<LocationType, string> = {
  site: "Areal", building: "Gebäude", zone: "Aussenzone", floor: "Stockwerk", room: "Raum",
};
export const actionLabel: Record<OrderAction["type"], string> = {
  assign: "Übernehmen", start: "Starten", block: "Blockiert melden", unblock: "Weiterarbeiten",
  submit: "Zur Prüfung geben", complete: "Abschliessen", approve: "Prüfung bestätigen",
  reject: "Zurückweisen", reopen: "Wieder eröffnen", cancel: "Abbrechen",
};
export const transitionErrorLabel: Record<TransitionError, string> = {
  invalidTransition: "Dieser Schritt ist im aktuellen Status nicht möglich.",
  notAllowed: "Dafür fehlt dir die Berechtigung.",
  reasonRequired: "Bitte eine Begründung angeben.",
  summaryRequired: "Bitte kurz festhalten, was gemacht wurde.",
  evidenceRequired: "Kritische Aufträge brauchen ein Foto als Nachweis.",
  reviewRequired: "Kritische Aufträge müssen geprüft werden, bevor sie als erledigt gelten.",
  independentReviewRequired: "Die Prüfung muss eine andere Person vornehmen als die ausführende.",
  ownerInactive: "Die zugewiesene Person ist nicht aktiv.",
};
