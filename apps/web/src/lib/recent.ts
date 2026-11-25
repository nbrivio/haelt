/** Zuletzt genutzte Einträge pro Gerät (Orte, Objekte). Nur Komfort, nie Quelle der Wahrheit. */
export function readRecent(key: string): string[] {
  try { return JSON.parse(localStorage.getItem(key) ?? "[]") as string[]; } catch { return []; }
}
export function pushRecent(key: string, id: string, max = 5): void {
  try { localStorage.setItem(key, JSON.stringify([id, ...readRecent(key).filter((x) => x !== id)].slice(0, max))); } catch { /* privat */ }
}
export const RECENT_ASSETS = "a-real.objekte.zuletzt";
