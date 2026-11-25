import type { OrderAction, WorkOrder } from "@a-real/domain";
import { isOverdue } from "./format";

type ActionType = OrderAction["type"];

/**
 * Pro Schritt genau eine Hauptaktion. Reihenfolge: was den Auftrag am weitesten
 * bringt und im aktuellen Status für diese Person sinnvoll ist.
 */
const PRIMARY_ORDER: ActionType[] = ["approve", "complete", "submit", "start", "unblock", "assign"];

export function primaryAction(actions: ActionType[], order: Pick<WorkOrder, "priority">): ActionType | null {
  // Kritische Aufträge werden nie direkt abgeschlossen, sondern zur Prüfung gegeben.
  const order_ = order.priority === "critical" ? PRIMARY_ORDER.filter((a) => a !== "complete") : PRIMARY_ORDER;
  return order_.find((a) => actions.includes(a)) ?? null;
}

/** Was eine Aktion an Text braucht: eigene Frage statt eines Sammelfelds «Notiz». */
export interface Prompt { question: string; hint: string; placeholder: string; tone: "primary" | "danger" | "neutral"; confirm: string; photo?: boolean }
export const prompts: Partial<Record<ActionType, Prompt>> = {
  submit: { question: "Was wurde gemacht?", hint: "Ein, zwei Sätze für die Prüfung.", placeholder: "z. B. Siphon gereinigt, läuft wieder ab", tone: "primary", confirm: "Zur Prüfung geben", photo: true },
  complete: { question: "Was wurde gemacht?", hint: "Steht später in der Historie des Ortes.", placeholder: "z. B. Leuchtmittel ersetzt, alle 4 brennen", tone: "primary", confirm: "Abschliessen", photo: false },
  block: { question: "Was fehlt, damit es weitergeht?", hint: "Die Leitung sieht den Grund sofort.", placeholder: "z. B. Ersatzteil bestellt, kommt Freitag", tone: "neutral", confirm: "Als blockiert melden" },
  reject: { question: "Was muss noch gemacht werden?", hint: "Geht zurück an die ausführende Person.", placeholder: "z. B. Foto zeigt den alten Zustand", tone: "neutral", confirm: "Zurückweisen" },
  reopen: { question: "Warum wieder eröffnen?", hint: "Der Auftrag wird wieder offen und braucht eine Zuständigkeit.", placeholder: "z. B. tropft erneut", tone: "neutral", confirm: "Wieder eröffnen" },
  cancel: { question: "Warum abbrechen?", hint: "Abgebrochene Aufträge bleiben in der Historie sichtbar.", placeholder: "z. B. doppelt erfasst", tone: "danger", confirm: "Auftrag abbrechen" },
};

/** Rang für «Als Nächstes»: kritisch, dann überfällig, dann begonnen, dann nach Termin. */
export function workRank(o: WorkOrder, meId: string, now = new Date()): number {
  let r = 0;
  if (o.priority === "critical") r -= 1000;
  if (isOverdue(o.dueAt, now)) r -= 400;
  if (o.ownerId === meId) r -= 200;
  if (o.status === "inProgress") r -= 100;
  if (o.status === "review") r -= 50;
  if (o.priority === "high") r -= 30;
  if (!o.ownerId) r -= 10;
  return r;
}
