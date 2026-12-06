import { z } from "zod";

/**
 * Kontrollen: wiederkehrende Prüfungen mit Checkliste (Spielplatz, Fluchtwege, Feuerlöscher …).
 * Ein Plan legt fest was, wo und wie oft; ein Durchgang hält fest, was vor Ort festgestellt wurde.
 * Mängel werden zu Aufträgen. Abschliessen kann nur ein Mensch; es gibt keine automatische Freigabe.
 */
export const ControlKind = z.enum(["playground", "safety", "fire", "technical", "grounds", "cleaning", "rounds", "winter", "meter", "work"]);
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

/**
 * Rhythmus wiederkehrender Arbeit (ADR 0026): alle n Tage, Wochen, Monate oder Jahre, optional nur in einer Saison
 * (Rasen April–Oktober, Winterdienst November–März). Wochentag und Uhrzeit ergeben sich aus der ersten Fälligkeit;
 * der Tag im Monat wird festgehalten, damit «am 31.» nicht nach dem Februar auf den 28. rutscht.
 */
export const Schedule = z.object({
  unit: z.enum(["day", "week", "month", "year"]),
  every: z.number().int().min(1).max(52),
  monthDay: z.number().int().min(1).max(31).nullable().optional(),
  seasonFrom: z.number().int().min(1).max(12).nullable().optional(),
  seasonTo: z.number().int().min(1).max(12).nullable().optional(),
  /** Nur Montag bis Freitag (Öffnungs- und Schliessrunde). Gilt für tägliche Arbeit. */
  workdays: z.boolean().nullable().optional(),
});
export type Schedule = z.infer<typeof Schedule>;

/**
 * Wiederkehrende Arbeit (ADR 0026). Mit Checkliste ist es eine Kontrolle, ohne eine einfache Arbeit
 * (Rasen mähen, Abfall bereitstellen). Beim Erledigen entsteht ein Durchgang, danach die nächste Fälligkeit.
 */
export const ControlPlan = Base.extend({
  name: z.string().trim().min(3),
  kind: ControlKind,
  locationId: z.string().min(1),
  intervalDays: z.number().int().min(1).max(366),
  items: z.array(ControlItem),
  active: z.boolean(),
  lastRunAt: z.string().nullable(),
  nextDueAt: z.string(),
  schedule: Schedule.nullable().optional(),
  /** Geschätzter Einsatz pro Durchgang in Minuten. */
  estimateMinutes: z.number().int().min(1).max(10_000).nullable().optional(),
  /** Zuständig; fehlt: das Team. */
  ownerId: z.string().nullable().optional(),
  /** Bezug zu einem Objekt (z. B. Spielplatzgerät), freiwillig. */
  assetId: z.string().nullable().optional(),
  /** Ausgesetzt bis (Ferien); bis dahin steht die Arbeit nicht in «Offen». */
  pausedUntil: z.string().nullable().optional(),
});
export type ControlPlan = z.infer<typeof ControlPlan>;

/** «open»: beim Abschliessen nicht beantwortet. Wird ausgewiesen, nie als «in Ordnung» gezählt. */
export const ControlResultValue = z.enum(["ok", "defect", "na", "open"]);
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
  /** Notiz zum Durchgang (freiwillig). */
  note: z.string().nullable().optional(),
  /** Tatsächlicher Einsatz in Minuten (freiwillig, sonst gilt die Schätzung). */
  minutes: z.number().int().min(1).max(10_000).nullable().optional(),
});
export type ControlRun = z.infer<typeof ControlRun>;

export const ControlPlanDraft = z.object({
  name: z.string().trim().min(3, "Der Name ist zu kurz"),
  kind: ControlKind,
  locationId: z.string().min(1, "Ort fehlt"),
  intervalDays: z.number().int().min(1).max(366),
  items: z.array(ControlItem).max(200),
  firstDueAt: z.string(),
  schedule: Schedule.nullable().optional(),
  estimateMinutes: z.number().int().min(1).max(10_000).nullable().optional(),
  ownerId: z.string().nullable().optional(),
  assetId: z.string().nullable().optional(),
});
export type ControlPlanDraft = z.infer<typeof ControlPlanDraft>;

export interface ResultDraft { itemId: string; result: ControlResultValue; note: string | null; photos: number; value?: number | null }

export type ControlCheck = { ok: true } | { ok: false; error: "incomplete" | "defectNote" | "unknownItem" | "valueMissing"; itemId?: string };

/**
 * Abschliessen geht jederzeit (ADR 0025): nicht beantwortete Punkte gelten als «offen» und werden ausgewiesen.
 * Pflicht bleibt nur, was den Nachweis trägt: jeder Mangel beschrieben, jede Zahl eingetragen, wo «in Ordnung» steht.
 */
export function checkResults(plan: Pick<ControlPlan, "items">, results: Pick<ResultDraft, "itemId" | "result" | "note" | "value">[]): ControlCheck {
  const ids = new Set(plan.items.map((i) => i.id));
  for (const r of results) if (!ids.has(r.itemId)) return { ok: false, error: "unknownItem", itemId: r.itemId };
  for (const item of plan.items) {
    const r = results.find((x) => x.itemId === item.id);
    if (!r || r.result === "open") continue;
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

/**
 * Nächste Fälligkeit nach einem Durchgang: vom bisherigen Termin aus im Rhythmus weiter (Wochentag und Uhrzeit bleiben),
 * bis sie nach dem Abschluss liegt; ausserhalb der Saison auf den ersten Termin der nächsten Saison.
 */
export function nextOccurrence(schedule: Schedule, previousDue: string, after: Date): string {
  const d = new Date(previousDue);
  const step = () => {
    if (schedule.unit === "day") d.setDate(d.getDate() + schedule.every);
    else if (schedule.unit === "week") d.setDate(d.getDate() + 7 * schedule.every);
    else {
      const day = schedule.monthDay ?? d.getDate();
      d.setDate(1);
      if (schedule.unit === "month") d.setMonth(d.getMonth() + schedule.every); else d.setFullYear(d.getFullYear() + schedule.every);
      d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
    }
  };
  let guard = 0;
  do { step(); } while (d <= after && ++guard < 2000);
  return toSeason(schedule, d).toISOString();
}

/**
 * Ausserhalb der Saison: auf den ersten passenden Tag im ersten Saisonmonat (gleiche Uhrzeit, bei Wochen gleicher Wochentag).
 * Tägliche Arbeit «nur werktags» rutscht vom Wochenende auf den Montag.
 */
export function toSeason(schedule: Pick<Schedule, "seasonFrom" | "seasonTo" | "unit" | "monthDay" | "workdays">, date: Date): Date {
  const { seasonFrom: f, seasonTo: t } = schedule;
  let d = new Date(date);
  if (f && t) {
    const m = d.getMonth() + 1;
    const inside = f <= t ? m >= f && m <= t : m >= f || m <= t;
    if (!inside) {
      const weekday = d.getDay();
      const yearShift = m > f ? 1 : 0;
      d = new Date(d);
      d.setFullYear(d.getFullYear() + yearShift, f - 1, schedule.monthDay ?? 1);
      if (schedule.unit === "week") while (d.getDay() !== weekday) d.setDate(d.getDate() + 1);
    }
  }
  if (schedule.workdays && schedule.unit === "day") while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
  return d;
}

/**
 * Termine eines Plans in einem Zeitraum, ab der nächsten Fälligkeit (Jahresplan, Export). Ausgesetzte Termine
 * fallen weg; ohne Rhythmus gilt das Intervall in Tagen. Höchstens 400 Termine.
 */
export function occurrences(plan: Pick<ControlPlan, "nextDueAt" | "schedule" | "intervalDays" | "pausedUntil" | "active">, from: Date, to: Date): Date[] {
  if (!plan.active) return [];
  const schedule: Schedule = plan.schedule ?? { unit: "day", every: Math.max(1, plan.intervalDays) };
  const out: Date[] = [];
  let due = plan.nextDueAt;
  const paused = plan.pausedUntil ? new Date(plan.pausedUntil) : null;
  for (let i = 0; i < 400; i++) {
    const d = new Date(due);
    if (d > to) break;
    if (d >= from && !(paused && d < paused)) out.push(d);
    due = nextOccurrence(schedule, due, d);
  }
  return out;
}

/**
 * Ab wann eine wiederkehrende Arbeit gilt, im Takt ihrer Fälligkeit: Tag der Erfassung, Uhrzeit der Fälligkeit,
 * bei Wochen derselbe Wochentag, bei Monaten und Jahren derselbe Tag im Monat. Grundlage für das Soll im Bericht.
 */
export function planAnchor(plan: Pick<ControlPlan, "createdAt" | "nextDueAt" | "schedule" | "intervalDays">): Date {
  const due = new Date(plan.nextDueAt);
  const d = new Date(plan.createdAt);
  d.setHours(due.getHours(), due.getMinutes(), 0, 0);
  const unit = plan.schedule?.unit ?? (plan.intervalDays === 7 ? "week" : "day");
  if (unit === "week") while (d.getDay() !== due.getDay()) d.setDate(d.getDate() + 1);
  if (unit === "month" || unit === "year") {
    const day = Math.min(plan.schedule?.monthDay ?? due.getDate(), 28);
    if (d.getDate() > day) d.setMonth(d.getMonth() + 1);
    d.setDate(day);
  }
  return d > due ? due : d;
}

/** Soll: wie oft eine Arbeit zwischen from und to fällig war, gerechnet ab ihrem Beginn. Winterdienst gilt nach Bedarf, ohne Soll. */
export function plannedRuns(plan: Pick<ControlPlan, "createdAt" | "nextDueAt" | "schedule" | "intervalDays" | "pausedUntil" | "active" | "kind">, from: Date, to: Date): number {
  if (plan.kind === "winter") return 0;
  return occurrences({ ...plan, nextDueAt: planAnchor(plan).toISOString() }, from, to).filter((d) => d < to).length;
}

/** Ungefähres Intervall in Tagen (für Anzeige und ältere Geräte). */
export const scheduleDays = (s: Pick<Schedule, "unit" | "every">) => Math.min(366, s.every * ({ day: 1, week: 7, month: 30, year: 365 } as const)[s.unit]);

const MONTHS_SHORT = ["Jan.", "Feb.", "März", "Apr.", "Mai", "Juni", "Juli", "Aug.", "Sept.", "Okt.", "Nov.", "Dez."];
/** «wöchentlich», «alle 3 Monate», «jährlich · April–Oktober». */
export function scheduleLabel(s: Schedule | null | undefined, intervalDays?: number): string {
  if (!s) return intervalLabel(intervalDays ?? 7);
  const base = s.every === 1 ? ({ day: "täglich", week: "wöchentlich", month: "monatlich", year: "jährlich" } as const)[s.unit]
    : `alle ${s.every} ${({ day: "Tage", week: "Wochen", month: "Monate", year: "Jahre" } as const)[s.unit]}`;
  const season = s.seasonFrom && s.seasonTo ? ` · ${MONTHS_SHORT[s.seasonFrom - 1]}–${MONTHS_SHORT[s.seasonTo - 1]}` : "";
  const work = s.workdays && s.unit === "day" ? (s.every === 1 ? "" : ", nur werktags") : "";
  return (s.workdays && s.unit === "day" && s.every === 1 ? "werktags" : base + work) + season;
}
export const minutesLabel = (m: number) => (m < 60 ? `${m} min` : m % 60 === 0 ? `${m / 60} h` : `${Math.floor(m / 60)} h ${m % 60} min`);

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
  rounds: "Runde", winter: "Winterdienst", meter: "Zählerstände", work: "Arbeit",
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
 *
 * Vorlagen mit `duty` bilden die Übersicht «Pflichten» (ADR 0038): typische Kontrollen einer Schulanlage,
 * je mit Grundlage und wer sie macht. Rhythmus und Punkte sind Vorschläge; massgebend bleiben Norm,
 * Hersteller und die zuständige Fachstelle.
 */
export type DutyGroup = "Spielplatz" | "Brandschutz" | "Wasser" | "Sporthalle";
export const DUTY_GROUPS: DutyGroup[] = ["Spielplatz", "Brandschutz", "Wasser", "Sporthalle"];
export interface Duty {
  group: DutyGroup;
  /** Worauf sich der Vorschlag stützt, kurz. */
  basis: string;
  /** Selbst mit dem eigenen Team oder durch eine Fachperson bzw. Fachfirma. */
  by: "self" | "firm";
  /** Ein Satz: wozu und wie oft. */
  why: string;
}
export interface ControlTemplate {
  key: string; name: string; kind: ControlKind; intervalDays: number; items: Omit<ControlItem, "id">[];
  /** Genauer Rhythmus, wo Tage nicht reichen (monatlich, jährlich). */
  schedule?: Pick<Schedule, "unit" | "every">;
  /** Geschätzter Aufwand pro Mal in Minuten. */
  minutes?: number;
  duty?: Duty;
}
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
    key: "spielplatz", name: "Spielplatz-Sichtkontrolle", kind: "playground", intervalDays: 7, minutes: 15,
    duty: { group: "Spielplatz", by: "self", basis: "SN EN 1176-7 · BFU-Fachdokumentation Spielplätze", why: "Visuelle Routinekontrolle auf offensichtliche Gefahren. Je nach Nutzung wöchentlich bis täglich." },
    items: [
      { text: "Keine Glasscherben, Spritzen oder gefährlichen Gegenstände", critical: true },
      { text: "Fallschutzflächen vollständig, ohne Löcher oder Verdichtungen", critical: true },
      { text: "Geräte ohne lose Teile, scharfe Kanten oder vorstehende Schrauben", critical: true },
      { text: "Seile, Ketten und Netze ohne sichtbare Schäden" },
      { text: "Sandkasten sauber, keine Tierverschmutzung" },
      { text: "Zäune, Tore und Abfalleimer in Ordnung" },
    ],
  },
  {
    key: "fluchtwege", name: "Fluchtwege und Notausgänge", kind: "safety", intervalDays: 7, minutes: 15,
    duty: { group: "Brandschutz", by: "self", basis: "VKF-Brandschutzvorschriften · Eigenkontrolle des Betreibers", why: "Fluchtwege frei, Türen gehen auf und schliessen. Wöchentlich, in der Halle vor jedem Anlass." },
    items: [
      { text: "Fluchtwege frei, nichts abgestellt", critical: true },
      { text: "Notausgänge von innen ohne Schlüssel zu öffnen", critical: true },
      { text: "Rettungszeichen und Notbeleuchtung sichtbar und intakt" },
      { text: "Brandschutztüren schliessen selbständig, nicht verkeilt", critical: true },
    ],
  },
  {
    key: "feuerloescher", name: "Feuerlöscher-Sichtprüfung", kind: "fire", intervalDays: 90, schedule: { unit: "month", every: 3 }, minutes: 30,
    duty: { group: "Brandschutz", by: "self", basis: "Kantonale Merkblätter Brandschutz (z. B. Uri, Schwyz) · VKF-Richtlinie Löscheinrichtungen", why: "Sichtkontrolle durch den Betreiber: sichtbar, zugänglich, betriebsbereit. Vierteljährlich." },
    items: [
      { text: "Alle Feuerlöscher am vorgesehenen Platz und gut sichtbar" },
      { text: "Plombe und Sicherungsstift vorhanden", critical: true },
      { text: "Manometer im grünen Bereich (falls vorhanden)" },
      { text: "Prüfetikette nicht abgelaufen" },
    ],
  },
  {
    key: "turnhalle", name: "Turnhalle vor Schulbeginn", kind: "safety", intervalDays: 1, minutes: 10,
    duty: { group: "Sporthalle", by: "self", basis: "BFU-Fachdokumentation Sporthallen", why: "Kurzer Blick vor dem ersten Turnen: Boden, Geräte, Tore. An Schultagen." },
    items: [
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
  {
    key: "reinigung", name: "Reinigung WC", kind: "cleaning", intervalDays: 1, minutes: 15, items: [
      { text: "Boden, WC und Lavabo gereinigt" },
      { text: "Papier, Seife und Handtücher aufgefüllt" },
      { text: "Abfall geleert" },
    ],
  },
  {
    key: "spielplatz-operativ", name: "Spielplatz: operative Inspektion", kind: "playground", intervalDays: 90, schedule: { unit: "month", every: 3 }, minutes: 60,
    duty: { group: "Spielplatz", by: "self", basis: "SN EN 1176-7 · BFU-Fachdokumentation Spielplätze", why: "Funktion und Stabilität der Geräte, Verschleiss. Alle ein bis drei Monate durch eine geschulte Person." },
    items: [
      { text: "Geräte stehen fest, nichts wackelt oder kippt", critical: true },
      { text: "Bewegliche Teile, Ketten, Lager und Gelenke ohne übermässigen Verschleiss", critical: true },
      { text: "Schrauben und Verbindungen fest, keine fehlenden Teile", critical: true },
      { text: "Fundamente nicht freiliegend" },
      { text: "Fallschutz: genügend dick, locker und frei von Fremdkörpern", critical: true },
      { text: "Holz ohne Fäulnis und Splitter, Metall ohne Durchrostung" },
    ],
  },
  {
    key: "spielplatz-jahr", name: "Spielplatz: Jahreshauptinspektion", kind: "playground", intervalDays: 365, schedule: { unit: "year", every: 1 }, minutes: 60,
    duty: { group: "Spielplatz", by: "firm", basis: "SN EN 1176-7 · BFU-Fachdokumentation Spielplätze", why: "Gesamtzustand von Geräten, Fundamenten und Böden. Einmal im Jahr durch eine sachkundige Person." },
    items: [
      { text: "Hauptinspektion durch Fachperson durchgeführt", critical: true },
      { text: "Bericht erhalten und abgelegt" },
      { text: "Beanstandete Geräte gesperrt und Mängel als Aufträge erfasst", critical: true },
    ],
  },
  {
    key: "feuerloescher-wartung", name: "Feuerlöscher: Wartung durch Fachfirma", kind: "fire", intervalDays: 365, schedule: { unit: "year", every: 1 }, minutes: 30,
    duty: { group: "Brandschutz", by: "firm", basis: "Herstellerangaben · VKF-Richtlinie Löscheinrichtungen", why: "Wartung nach Hersteller, in der Regel alle drei Jahre. Einmal im Jahr prüfen, welche Geräte fällig sind." },
    items: [
      { text: "Prüfetiketten durchgesehen: fällige Geräte notiert" },
      { text: "Fachfirma für die fälligen Geräte aufgeboten" },
      { text: "Wartungsnachweis erhalten und abgelegt" },
    ],
  },
  {
    key: "notlicht", name: "Notbeleuchtung: Funktionsprüfung", kind: "fire", intervalDays: 30, schedule: { unit: "month", every: 1 }, minutes: 20,
    duty: { group: "Brandschutz", by: "self", basis: "SN EN 50172 · Angaben der Fachfirma", why: "Stromausfall kurz simulieren: jede Leuchte schaltet auf Notbetrieb. Monatlich." },
    items: [
      { text: "Netzausfall simuliert: alle Notleuchten schalten um", critical: true },
      { text: "Rettungszeichen leuchten und sind lesbar", critical: true },
      { text: "Anzeigen an Zentrale oder Leuchten ohne Störung" },
    ],
  },
  {
    key: "notlicht-jahr", name: "Notbeleuchtung: Jahresprüfung", kind: "fire", intervalDays: 365, schedule: { unit: "year", every: 1 }, minutes: 120,
    duty: { group: "Brandschutz", by: "firm", basis: "SN EN 50172 · Angaben der Fachfirma", why: "Jede Leuchte über die volle Betriebsdauer prüfen. Einmal im Jahr, meist durch die Fachfirma." },
    items: [
      { text: "Betriebsdauer aller Leuchten über die volle Zeit geprüft", critical: true },
      { text: "Schwache Akkus und defekte Leuchten ersetzt" },
      { text: "Prüfbuch nachgeführt" },
    ],
  },
  {
    key: "warmwasser", name: "Warmwasser und Duschen: Temperaturen", kind: "technical", intervalDays: 30, schedule: { unit: "month", every: 1 }, minutes: 20,
    duty: { group: "Wasser", by: "self", basis: "TBDV (SR 817.022.11) · BAG/BLV-Empfehlungen Legionellen · kantonale Merkblätter", why: "Selbstkontrolle für öffentlich zugängliche Duschen: Temperaturen messen und aufschreiben. Monatlich." },
    items: [
      { text: "Warmwasser am Boiler-Ausgang", type: "number", unit: "°C", hint: "Soll: mindestens 60 °C" },
      { text: "Zirkulation, Rücklauf", type: "number", unit: "°C", hint: "Soll: mindestens 55 °C" },
      { text: "Warmwasser an der entferntesten Dusche", type: "number", unit: "°C", hint: "Soll: mindestens 50 °C" },
      { text: "Kaltwasser", type: "number", unit: "°C", hint: "Soll: höchstens 25 °C" },
    ],
  },
  {
    key: "duschen-spuelen", name: "Wenig genutzte Duschen spülen", kind: "technical", intervalDays: 7, minutes: 20,
    duty: { group: "Wasser", by: "self", basis: "BAG/BLV-Empfehlungen Legionellen · kantonale Merkblätter", why: "Stehendes Wasser vermeiden: an allen Armaturen warm und kalt beziehen. Wöchentlich, in den Ferien besonders." },
    items: [
      { text: "Alle Duschen warm und kalt laufen gelassen" },
      { text: "Selten genutzte Hähne und Aussenanschlüsse gespült" },
      { text: "Nichts Auffälliges an Farbe oder Geruch", critical: true },
    ],
  },
  {
    key: "turngeraete-jahr", name: "Turn- und Sportgeräte: Jahresinspektion", kind: "safety", intervalDays: 365, schedule: { unit: "year", every: 1 }, minutes: 60,
    duty: { group: "Sporthalle", by: "firm", basis: "Herstellerangaben · BFU-Fachdokumentation Sporthallen", why: "Fest eingebaute und mobile Geräte, Aufhängungen und Tore. Üblich einmal im Jahr durch eine Fachfirma." },
    items: [
      { text: "Inspektion durch Fachfirma durchgeführt", critical: true },
      { text: "Prüfbericht erhalten und abgelegt" },
      { text: "Beanstandete Geräte gesperrt und Mängel als Aufträge erfasst", critical: true },
    ],
  },
];

const plain = (t: string) => t.toLowerCase().replace(/[^a-z0-9äöü]+/g, " ").trim();

/**
 * Welche Pflichten sind auf diesem Areal eingerichtet? Eine Vorlage gilt als eingerichtet, wenn eine laufende
 * Arbeit ihren Namen trägt (auch mit Zusatz, z. B. «Spielplatz-Sichtkontrolle Kindergarten»).
 * Umbenannte Arbeit wird nicht erkannt; das führt höchstens zu «fehlt», nie zu einem falschen «eingerichtet».
 */
export function dutyCoverage<P extends Pick<ControlPlan, "name" | "active">>(plans: P[]): { template: ControlTemplate & { duty: Duty }; plans: P[] }[] {
  const duties = controlTemplates.filter((t): t is ControlTemplate & { duty: Duty } => !!t.duty);
  // Längere Namen zuerst zuordnen, damit «Feuerlöscher: Wartung …» nicht bei «Feuerlöscher» landet
  const order = [...duties].sort((a, b) => b.name.length - a.name.length);
  const taken = new Map<string, P[]>();
  for (const p of plans.filter((x) => x.active)) {
    const hit = order.find((t) => plain(p.name).includes(plain(t.name)));
    if (hit) taken.set(hit.key, [...(taken.get(hit.key) ?? []), p]);
  }
  return duties.map((template) => ({ template, plans: taken.get(template.key) ?? [] }));
}
