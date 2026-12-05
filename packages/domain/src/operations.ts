import { z } from "zod";

const Base = z.object({ id: z.string().min(1), orgId: z.string().min(1), createdAt: z.string(), updatedAt: z.string(), version: z.number().int().nonnegative() });
const text = (max: number) => z.string().trim().max(max);

/**
 * Fachfirma oder Ansprechperson: Heizung, Elektriker, Lift. Hängt optional an Orten,
 * damit beim Auftrag im Gebäude die passende Firma oben steht.
 */
export const Contact = Base.extend({
  name: z.string().trim().min(2).max(120),
  trade: text(80).nullable(),
  /** Kontaktperson bei der Firma. Freiwillig, rückwärtskompatibel. */
  person: text(120).nullable().optional(),
  phone: text(40).nullable(),
  email: text(120).nullable(),
  note: text(500).nullable(),
  locationIds: z.array(z.string()),
  archivedAt: z.string().nullable(),
});
export type Contact = z.infer<typeof Contact>;

export const ContactDraft = z.object({
  name: z.string().trim().min(2, "Name fehlt").max(120),
  trade: text(80).nullable(),
  person: text(120).nullable().optional(),
  phone: text(40).nullable().refine((v) => !v || /^[+0-9 ()/.-]{6,40}$/.test(v), "Telefonnummer prüfen"),
  email: text(120).nullable().refine((v) => !v || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v), "E-Mail prüfen"),
  note: text(500).nullable(),
  locationIds: z.array(z.string()).max(50),
});
export type ContactDraft = z.infer<typeof ContactDraft>;

/** Verbrauchsmaterial: Bestand mit Mindestbestand, Lagerort ist ein bestehender Raum. */
export const StockItem = Base.extend({
  name: z.string().trim().min(2).max(120),
  unit: z.string().trim().min(1).max(20),
  quantity: z.number().finite(),
  minQuantity: z.number().finite().min(0),
  locationId: z.string().min(1),
  archivedAt: z.string().nullable(),
});
export type StockItem = z.infer<typeof StockItem>;

export const StockItemDraft = z.object({
  name: z.string().trim().min(2, "Name fehlt").max(120),
  unit: z.string().trim().min(1, "Einheit fehlt").max(20),
  quantity: z.number().finite().min(0, "Bestand kann nicht negativ sein"),
  minQuantity: z.number().finite().min(0, "Mindestbestand kann nicht negativ sein"),
  locationId: z.string().min(1, "Lagerort fehlt"),
});
export type StockItemDraft = z.infer<typeof StockItemDraft>;

/**
 * Bewegung: Entnahme und Zugang sind Differenzen und vertragen sich offline (zwei Geräte nehmen je eine Rolle,
 * beide zählen). «Gezählt» setzt den Bestand und braucht den aktuellen Stand.
 */
export const StockReason = z.enum(["take", "add", "count"]);
export type StockReason = z.infer<typeof StockReason>;
export const StockMovement = Base.extend({
  itemId: z.string().min(1),
  reason: StockReason,
  delta: z.number().finite(),
  quantityAfter: z.number().finite(),
  orderId: z.string().nullable(),
  actorId: z.string().min(1),
});
export type StockMovement = z.infer<typeof StockMovement>;

/** Unter Mindestbestand (oder bei negativem Bestand: zählen). */
export type StockState = "ok" | "low" | "out" | "check";
export function stockState(i: Pick<StockItem, "quantity" | "minQuantity">): StockState {
  if (i.quantity < 0) return "check";
  if (i.quantity === 0) return "out";
  return i.quantity <= i.minQuantity ? "low" : "ok";
}
export const stockStateLabel: Record<StockState, string> = { ok: "Genügend", low: "Nachbestellen", out: "Leer", check: "Bestand zählen" };

/** Abwesenheit mit Stellvertretung: offene Aufträge gehen beim Anlegen an die Vertretung. */
export const Absence = Base.extend({
  memberId: z.string().min(1),
  deputyId: z.string().min(1),
  startsAt: z.string(),
  endsAt: z.string(),
  note: text(500).nullable(),
  /** Aufträge, die bei der Übergabe an die Vertretung gingen. */
  orderIds: z.array(z.string()),
  endedAt: z.string().nullable(),
});
export type Absence = z.infer<typeof Absence>;

export const AbsenceDraft = z.object({
  memberId: z.string().min(1, "Person fehlt"),
  deputyId: z.string().min(1, "Vertretung fehlt"),
  startsAt: z.string(),
  endsAt: z.string(),
  note: text(500).nullable(),
}).refine((d) => d.memberId !== d.deputyId, { message: "Die Vertretung muss eine andere Person sein", path: ["deputyId"] })
  .refine((d) => new Date(d.endsAt) > new Date(d.startsAt), { message: "Das Ende liegt vor dem Beginn", path: ["endsAt"] });
export type AbsenceDraft = z.infer<typeof AbsenceDraft>;

/** Anlass auf dem Areal (ADR 0033): Vermietung, Schulanlass, Sonstiges. Leicht: Zeit, Ort, Veranstalter, Notiz. */
export const EVENT_KINDS = ["rental", "school", "other"] as const;
export const AreaEvent = Base.extend({
  title: z.string().trim().min(1).max(80),
  kind: z.enum(EVENT_KINDS),
  locationId: z.string().min(1),
  startsAt: z.string(),
  endsAt: z.string(),
  /** Verein, Klasse, Firma. Keine Telefonnummern: die gehören nicht in einen Kalender, den alle sehen. */
  organizer: text(80).nullable(),
  note: text(500).nullable(),
  /** Gelöscht: bleibt für den Prüfpfad, erscheint nirgends mehr. */
  cancelledAt: z.string().nullable(),
});
export type AreaEvent = z.infer<typeof AreaEvent>;

export const AreaEventDraft = z.object({
  title: z.string().trim().min(1, "Titel fehlt").max(80, "Titel ist zu lang (höchstens 80 Zeichen)"),
  kind: z.enum(EVENT_KINDS),
  locationId: z.string().min(1, "Ort fehlt"),
  startsAt: z.string().min(1, "Beginn fehlt"),
  endsAt: z.string().min(1, "Ende fehlt"),
  organizer: text(80).nullable(),
  note: text(500).nullable(),
}).refine((d) => new Date(d.endsAt) > new Date(d.startsAt), { message: "Das Ende liegt vor dem Beginn", path: ["endsAt"] });
export type AreaEventDraft = z.infer<typeof AreaEventDraft>;

export const isAbsent = (a: Pick<Absence, "startsAt" | "endsAt" | "endedAt">, now = new Date()) =>
  !a.endedAt && new Date(a.startsAt) <= now && now < new Date(a.endsAt);

/** Nächste Fälligkeit eines wiederkehrenden Auftrags: vom bisherigen Termin aus, bis sie in der Zukunft liegt. */
export function nextRepeatDue(repeat: { unit: "day" | "week" | "month"; every: number }, previousDue: string | null, doneAt: Date, dayEnd?: string | null): string {
  const step = (d: Date) => {
    if (repeat.unit === "day") d.setDate(d.getDate() + repeat.every);
    else if (repeat.unit === "week") d.setDate(d.getDate() + 7 * repeat.every);
    else {
      const day = d.getDate();
      d.setDate(1); d.setMonth(d.getMonth() + repeat.every);
      d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
    }
  };
  let d: Date;
  if (previousDue) d = new Date(previousDue);
  else {
    d = new Date(doneAt);
    const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(dayEnd ?? "");
    d.setHours(m ? Number(m[1]) : 17, m ? Number(m[2]) : 0, 0, 0);
  }
  step(d);
  // Nach langer Pause (Ferien) nicht eine Reihe überfälliger Aufträge: der nächste Termin nach dem Abschluss.
  while (d <= doneAt) step(d);
  return d.toISOString();
}

export const repeatLabel = (r: { unit: "day" | "week" | "month"; every: number }) =>
  r.unit === "day" ? (r.every === 1 ? "täglich" : `alle ${r.every} Tage`)
    : r.unit === "week" ? (r.every === 1 ? "wöchentlich" : `alle ${r.every} Wochen`)
      : r.every === 1 ? "monatlich" : `alle ${r.every} Monate`;
