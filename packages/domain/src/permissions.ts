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
  | "control.plan"
  | "contact.edit"
  | "stock.edit"
  | "stock.move"
  | "absence.manage"
  | "report.view"
  | "location.qr";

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
  "control.plan": ["lead"],
  "contact.edit": ["lead", "caretaker"],
  "stock.edit": ["lead", "caretaker"],
  "stock.move": ["lead", "caretaker", "cleaning"],
  "absence.manage": ["lead"],
  "report.view": ["lead"],
  "location.qr": ["lead"],
};

/** Standard ist «nein»: unbekannte Rechte oder Rollen ergeben false. */
export function can(role: Role, permission: Permission): boolean {
  return MATRIX[permission]?.includes(role) ?? false;
}
