import { z } from "zod";

/**
 * Kontrollen: wiederkehrende Prüfungen mit Checkliste (Spielplatz, Fluchtwege, Feuerlöscher …).
 * Ein Plan legt fest was, wo und wie oft; ein Durchgang hält fest, was vor Ort festgestellt wurde.
 * Mängel werden zu Aufträgen. Abschliessen kann nur ein Mensch; es gibt keine automatische Freigabe.
 */
export const ControlKind = z.enum(["playground", "safety", "fire", "technical", "grounds", "cleaning", "rounds", "winter", "meter"]);
export type ControlKind = z.infer<typeof ControlKind>;

export const ControlItem = z.object({
  id: z.string().min(1),
  text: z.string().trim().min(3),
  hint: z.string().nullable().optional(),
  /** Mangel an diesem Punkt ist sicherheitsrelevant: Auftrag wird kritisch (Foto und Vier-Augen-Prüfung). */
  critical: z.boolean().optional(),
  /** «number»: Zahl erfassen (Zählerstand, Streumittel). Fehlt: Sichtprüfung OK / Mangel / entfällt. */
  type: z.enum(["check", "number"]).optional(),
  unit: z.string().trim().max(12).nullable().optional(),
});
export type ControlItem = z.infer<typeof ControlItem>;

const Base = z.object({ id: z.string().min(1), orgId: z.string().min(1), createdAt: z.string(), updatedAt: z.string(), version: z.number().int().nonnegative() });

export const ControlPlan = Base.extend({
  name: z.string().trim().min(3),
  kind: ControlKind,
  locationId: z.string().min(1),
  intervalDays: z.number().int().min(1).max(366),
  items: z.array(ControlItem).min(1),
  active: z.boolean(),
  lastRunAt: z.string().nullable(),
  nextDueAt: z.string(),
});
export type ControlPlan = z.infer<typeof ControlPlan>;

export const ControlResultValue = z.enum(["ok", "defect", "na"]);
export type ControlResultValue = z.infer<typeof ControlResultValue>;
export const ControlResult = z.object({
  itemId: z.string().min(1),
  result: ControlResultValue,
  note: z.string().nullable(),
  photoIds: z.array(z.string()),
  /** Bei Prüfpunkten mit Zahl. */
  value: z.number().finite().nullable().optional(),
});
export type ControlResult = z.infer<typeof ControlResult>;

export const ControlRun = Base.extend({
  planId: z.string().min(1),
  locationId: z.string().min(1),
  actorId: z.string().min(1),
  finishedAt: z.string(),
  results: z.array(ControlResult),
  defectOrderIds: z.array(z.string()),
});
export type ControlRun = z.infer<typeof ControlRun>;

export const ControlPlanDraft = z.object({
  name: z.string().trim().min(3, "Der Name ist zu kurz"),
  kind: ControlKind,
  locationId: z.string().min(1, "Ort fehlt"),
  intervalDays: z.number().int().min(1).max(366),
  items: z.array(ControlItem).min(1, "Mindestens ein Prüfpunkt"),
  firstDueAt: z.string(),
});
export type ControlPlanDraft = z.infer<typeof ControlPlanDraft>;

export interface ResultDraft { itemId: string; result: ControlResultValue; note: string | null; photos: number; value?: number | null }

export type ControlCheck = { ok: true } | { ok: false; error: "incomplete" | "defectNote" | "unknownItem" | "valueMissing"; itemId?: string };

/** Ein Durchgang ist vollständig, wenn jeder Punkt beantwortet ist und jeder Mangel beschrieben ist. */
export function checkResults(plan: Pick<ControlPlan, "items">, results: Pick<ResultDraft, "itemId" | "result" | "note" | "value">[]): ControlCheck {
  const ids = new Set(plan.items.map((i) => i.id));
  for (const r of results) if (!ids.has(r.itemId)) return { ok: false, error: "unknownItem", itemId: r.itemId };
  for (const item of plan.items) {
    const r = results.find((x) => x.itemId === item.id);
    if (!r) return { ok: false, error: "incomplete", itemId: item.id };
    if (r.result === "defect" && !r.note?.trim()) return { ok: false, error: "defectNote", itemId: item.id };
    if (item.type === "number" && r.result === "ok" && (r.value === null || r.value === undefined || !Number.isFinite(r.value))) return { ok: false, error: "valueMissing", itemId: item.id };
  }
  return { ok: true };
}

/** Nächste Fälligkeit: ab Abschluss plus Intervall, am Morgen um 07:00 Ortszeit des Geräts. */
export function nextDue(finishedAt: Date, intervalDays: number): string {
  const d = new Date(finishedAt);
  d.setDate(d.getDate() + intervalDays);
  d.setHours(7, 0, 0, 0);
  return d.toISOString();
}

export type DueState = "overdue" | "today" | "soon" | "later";
/** «bald» heisst: innerhalb der nächsten 3 Tage. */
export function dueState(nextDueAt: string, now = new Date()): DueState {
  const due = new Date(nextDueAt);
  const endToday = new Date(now); endToday.setHours(23, 59, 59, 999);
  const startToday = new Date(now); startToday.setHours(0, 0, 0, 0);
  if (due < startToday) return "overdue";
  if (due <= endToday) return "today";
  if (due.getTime() - endToday.getTime() <= 3 * 86_400_000) return "soon";
  return "later";
}

export const intervalLabel = (days: number) =>
  days === 1 ? "täglich" : days === 7 ? "wöchentlich" : days === 14 ? "alle 2 Wochen" : days === 30 || days === 31 ? "monatlich"
    : days === 91 || days === 90 ? "quartalsweise" : days === 365 ? "jährlich" : `alle ${days} Tage`;

export const controlKindLabel: Record<ControlKind, string> = {
  playground: "Spielplatz", safety: "Sicherheit", fire: "Brandschutz", technical: "Technik", grounds: "Aussenanlage", cleaning: "Reinigung",
  rounds: "Runde", winter: "Winterdienst", meter: "Zählerstände",
};

/**
 * Zahl gegenüber dem letzten Wert: Zählerstände steigen und springen selten.
 * Gibt einen Hinweis zurück, nie eine Sperre: vor Ort kann ein Zähler getauscht worden sein.
 */
export function valueHint(item: Pick<ControlItem, "type" | "unit">, value: number | null | undefined, last: number | null | undefined, kind?: ControlKind): string | null {
  if (item.type !== "number" || value === null || value === undefined || last === null || last === undefined) return null;
  if (kind === "meter") {
    if (value < last) return `Kleiner als beim letzten Mal (${fmtNumber(last)}${item.unit ? ` ${item.unit}` : ""}). Zähler getauscht?`;
    if (last > 0 && value > last * 3) return `Mehr als dreimal so viel wie beim letzten Mal (${fmtNumber(last)}). Bitte prüfen.`;
  }
  return null;
}
export const fmtNumber = (n: number) => n.toLocaleString("de-CH", { maximumFractionDigits: 2 });

/**
 * Vorlagen als Ausgangspunkt. Bewusst allgemein formuliert: Sie ersetzen weder Herstellerangaben
 * noch Normen oder die Vorgaben der Gemeinde und sind vor Gebrauch anzupassen.
 */
export interface ControlTemplate { key: string; name: string; kind: ControlKind; intervalDays: number; items: Omit<ControlItem, "id">[] }
export const controlTemplates: ControlTemplate[] = [
  {
    key: "oeffnung", name: "Öffnungsrunde", kind: "rounds", intervalDays: 1, items: [
      { text: "Alarmanlage ausgeschaltet, keine Meldung" },
      { text: "Eingänge und Notausgänge aufgeschlossen", critical: true },
      { text: "Heizung und Lüftung laufen, Räume warm" },
      { text: "Licht in Gängen und Treppenhäusern an" },
      { text: "Keine Schäden, Einbruchspuren oder Wasser am Boden", critical: true },
    ],
  },
  {
    key: "schliessung", name: "Schliessrunde", kind: "rounds", intervalDays: 1, items: [
      { text: "Fenster geschlossen, auch Oberlichter" },
      { text: "Licht aus, Geräte aus (Beamer, Herdplatten)" },
      { text: "Wasserhähne zu, keine laufende Spülung" },
      { text: "Aussentüren abgeschlossen", critical: true },
      { text: "Alarmanlage eingeschaltet" },
    ],
  },
  {
    key: "winterdienst", name: "Winterdienst", kind: "winter", intervalDays: 1, items: [
      { text: "Hauptzugang und Eingänge geräumt", critical: true },
      { text: "Treppen und Rampen gestreut", critical: true },
      { text: "Pausenplatz und Wege geräumt oder abgesperrt", critical: true },
      { text: "Streumittel verbraucht", type: "number", unit: "kg", hint: "Ungefähr genügt" },
    ],
  },
  {
    key: "zaehler", name: "Zählerstände", kind: "meter", intervalDays: 30, items: [
      { text: "Strom", type: "number", unit: "kWh" },
      { text: "Wasser", type: "number", unit: "m³" },
      { text: "Gas oder Heizöl", type: "number", unit: "m³", hint: "Bei Heizöl Liter im Tank" },
    ],
  },
  {
    key: "spielplatz", name: "Spielplatz-Sichtkontrolle", kind: "playground", intervalDays: 7, items: [
      { text: "Keine Glasscherben, Spritzen oder gefährlichen Gegenstände", critical: true },
      { text: "Fallschutzflächen vollständig, ohne Löcher oder Verdichtungen", critical: true },
      { text: "Geräte ohne lose Teile, scharfe Kanten oder vorstehende Schrauben", critical: true },
      { text: "Seile, Ketten und Netze ohne sichtbare Schäden" },
      { text: "Sandkasten sauber, keine Tierverschmutzung" },
      { text: "Zäune, Tore und Abfalleimer in Ordnung" },
    ],
  },
  {
    key: "fluchtwege", name: "Fluchtwege und Notausgänge", kind: "safety", intervalDays: 7, items: [
      { text: "Fluchtwege frei, nichts abgestellt", critical: true },
      { text: "Notausgänge von innen ohne Schlüssel zu öffnen", critical: true },
      { text: "Rettungszeichen und Notbeleuchtung sichtbar und intakt" },
      { text: "Brandschutztüren schliessen selbständig, nicht verkeilt", critical: true },
    ],
  },
  {
    key: "feuerloescher", name: "Feuerlöscher-Sichtprüfung", kind: "fire", intervalDays: 30, items: [
      { text: "Alle Feuerlöscher am vorgesehenen Platz und gut sichtbar" },
      { text: "Plombe und Sicherungsstift vorhanden", critical: true },
      { text: "Manometer im grünen Bereich (falls vorhanden)" },
      { text: "Prüfetikette nicht abgelaufen" },
    ],
  },
  {
    key: "turnhalle", name: "Turnhalle vor Schulbeginn", kind: "safety", intervalDays: 1, items: [
      { text: "Boden trocken und ohne Stolperstellen", critical: true },
      { text: "Geräte korrekt verstaut, Gerätetore geschlossen" },
      { text: "Ballwände und Netze unbeschädigt" },
      { text: "Garderoben und Duschen sauber, kein Wasser auf dem Boden" },
    ],
  },
  {
    key: "aussen", name: "Aussenrundgang Areal", kind: "grounds", intervalDays: 1, items: [
      { text: "Wege und Treppen frei, bei Glätte gestreut", critical: true },
      { text: "Abfalleimer geleert, kein Littering" },
      { text: "Beleuchtung aussen funktioniert" },
      { text: "Keine Schäden an Fassaden, Fenstern oder Zäunen" },
    ],
  },
];
