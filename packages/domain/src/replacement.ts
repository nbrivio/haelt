import type { Asset } from "./schemas";

/**
 * Lager, Geräte: Wann braucht es ein neues? (Konzept 26.11.2026, 2b)
 * «nötig»: Zustand mangelhaft oder unsicher, oder die Nutzungsdauer ist erreicht.
 * «bald»: Nutzungsdauer endet nächstes Jahr, oder Zustand befriedigend nach halber Nutzungsdauer.
 * Ohne Anschaffungsjahr und Nutzungsdauer zählt nur der Zustand.
 */
export interface Replacement { state: "due" | "soon"; /** Jahr, in dem die Nutzungsdauer endet. */ year: number | null; reason: "condition" | "age" }

export function replacement(a: Pick<Asset, "condition" | "acquiredYear" | "lifespanYears">, now = new Date()): Replacement | null {
  const thisYear = now.getFullYear();
  const year = a.acquiredYear != null && a.lifespanYears != null ? a.acquiredYear + a.lifespanYears : null;
  if (a.condition === "poor" || a.condition === "unsafe") return { state: "due", year, reason: "condition" };
  if (year !== null && year <= thisYear) return { state: "due", year, reason: "age" };
  if (year !== null && year === thisYear + 1) return { state: "soon", year, reason: "age" };
  if (year !== null && a.condition === "fair" && thisYear - a.acquiredYear! >= a.lifespanYears! / 2) return { state: "soon", year, reason: "condition" };
  return null;
}

/** «Ersatz nötig», «Ersatz 2027» oder «Ersatz bald». Ein Jahr steht nur da, wenn es das Ende der Nutzungsdauer ist. */
export const replacementLabel = (r: Replacement): string => (r.state === "due" ? "Ersatz nötig" : r.reason === "age" && r.year ? `Ersatz ${r.year}` : "Ersatz bald");
