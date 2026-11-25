/**
 * Arbeitstage: Termine wie «heute», «morgen», «bis Freitag» enden am Tagesende des Teams,
 * nicht um Mitternacht. Wer um 6 Uhr beginnt, hört früher auf.
 */
export const DEFAULT_DAY_END = "17:00";
export type DueChoice = "none" | "today" | "tomorrow" | "week";

export function dayEndParts(dayEnd: string | undefined | null): [number, number] {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(dayEnd ?? "");
  return m ? [Number(m[1]), Number(m[2])] : [17, 0];
}

/** Fälligkeit aus einer Tageswahl. «Bis Freitag» am Freitag selbst meint den Freitag eine Woche später nur, wenn das Tagesende schon vorbei ist. */
export function dueAtFor(choice: DueChoice, now: Date, dayEnd?: string | null): string | null {
  if (choice === "none") return null;
  const [h, m] = dayEndParts(dayEnd);
  const d = new Date(now);
  d.setSeconds(0, 0);
  if (choice === "tomorrow") d.setDate(d.getDate() + 1);
  if (choice === "week") {
    let add = (5 - d.getDay() + 7) % 7;
    const endToday = new Date(now); endToday.setHours(h, m, 0, 0);
    if (add === 0 && now >= endToday) add = 7;
    d.setDate(d.getDate() + add);
  }
  d.setHours(h, m, 0, 0);
  // «Heute» nach Tagesende: nicht schon überfällig anlegen, sondern Ende des Kalendertags.
  if (choice === "today" && d <= now) d.setHours(23, 59, 0, 0);
  return d.toISOString();
}

/** Begrüssung passend zu frühem Arbeitsbeginn: ab 4 Uhr ist es Morgen. */
export function greetingFor(hour: number): string {
  return hour < 4 ? "Gute Nacht" : hour < 11 ? "Guten Morgen" : hour < 14 ? "Guten Tag" : hour < 18 ? "Guten Nachmittag" : "Guten Abend";
}
