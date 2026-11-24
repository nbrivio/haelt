import type { Role } from "./schemas";

export type Permission =
  | "asset.create"
  | "asset.edit"
  | "issue.create"
  | "issue.triage"
  | "order.viewAll"
  | "team.view";

const MATRIX: Record<Permission, Role[]> = {
  "asset.create": ["lead", "caretaker"],
  "asset.edit": ["lead", "caretaker"],
  "issue.create": ["lead", "caretaker", "cleaning"],
  "issue.triage": ["lead"],
  "order.viewAll": ["lead", "caretaker"],
  "team.view": ["lead", "caretaker", "cleaning"],
};

/** Standard ist «nein»: unbekannte Rechte oder Rollen ergeben false. */
export function can(role: Role, permission: Permission): boolean {
  return MATRIX[permission]?.includes(role) ?? false;
}
