import type { Role } from "./schemas";

export type Permission =
  | "asset.create"
  | "asset.edit"
  | "issue.create"
  | "issue.triage"
  | "order.viewAll"
  | "team.view"
  | "site.configure"
  | "location.name"
  | "control.run"
  | "control.clean"
  | "control.plan"
  | "contact.edit"
  | "stock.edit"
  | "stock.move"
  | "absence.manage"
  | "event.manage"
  | "report.view"
  | "location.qr"
  | "location.edit";

const MATRIX: Record<Permission, Role[]> = {
  "asset.create": ["lead", "caretaker"],
  "asset.edit": ["lead", "caretaker"],
  "issue.create": ["lead", "caretaker", "cleaning"],
  "issue.triage": ["lead"],
  "order.viewAll": ["lead", "caretaker"],
  "team.view": ["lead", "caretaker", "cleaning"],
  "site.configure": ["lead"],
  "location.name": ["lead", "caretaker"],
  "control.run": ["lead", "caretaker"],
  /** Reinigungsnachweis (ADR 0038): die Reinigung bestätigt Arbeit der Art «Reinigung», sonst nichts. */
  "control.clean": ["lead", "caretaker", "cleaning"],
  "control.plan": ["lead"],
  "contact.edit": ["lead", "caretaker"],
  "stock.edit": ["lead", "caretaker"],
  "stock.move": ["lead", "caretaker", "cleaning"],
  "event.manage": ["lead", "caretaker"],
  "absence.manage": ["lead"],
  "report.view": ["lead"],
  "location.qr": ["lead"],
  /** Räume und Plätze anlegen und ändern; Gebäude, Zonen und das Areal selbst bleiben bei der Leitung (site.configure). */
  "location.edit": ["lead", "caretaker"],
};

/** Standard ist «nein»: unbekannte Rechte oder Rollen ergeben false. */
export function can(role: Role, permission: Permission): boolean {
  return MATRIX[permission]?.includes(role) ?? false;
}
