/** Rückmeldungen aus dem Test der Version 0.9: bleiben auf dem Gerät, bis sie kopiert oder geteilt werden. */
export type FeedbackKind = "stoert" | "fehlt" | "gefaellt" | "frage";
export const feedbackKindLabel: Record<FeedbackKind, string> = { stoert: "Hat gestört", fehlt: "Fehlt mir", gefaellt: "Gefällt mir", frage: "Unklar" };
export interface FeedbackNote { id: string; at: string; kind: FeedbackKind | null; text: string; page: string; role: string; person: string; viewport: string; theme: string; version: string }

const KEY = "a-real.rueckmeldungen";
export function readFeedback(): FeedbackNote[] {
  try { return JSON.parse(localStorage.getItem(KEY) ?? "[]") as FeedbackNote[]; } catch { return []; }
}
export function addFeedback(n: FeedbackNote) {
  try { localStorage.setItem(KEY, JSON.stringify([n, ...readFeedback()].slice(0, 300))); } catch { /* voll oder privat */ }
}
export function clearFeedback() { try { localStorage.removeItem(KEY); } catch { /* privat */ } }

/** Als Text zum Kopieren oder Teilen, eine Rückmeldung pro Block. */
export function feedbackText(list: FeedbackNote[]): string {
  return list.map((n) => [
    `${new Date(n.at).toLocaleString("de-CH")} · ${n.kind ? feedbackKindLabel[n.kind] : "Rückmeldung"} · Seite ${n.page}`,
    n.text,
    `(${n.person}, ${n.role} · ${n.viewport} · ${n.theme} · Version ${n.version})`,
  ].join("\n")).join("\n\n");
}
