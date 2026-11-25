import type { Location } from "@a-real/domain";

const dt = new Intl.DateTimeFormat("de-CH", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Zurich" });
const d = new Intl.DateTimeFormat("de-CH", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Zurich" });
const short = new Intl.DateTimeFormat("de-CH", { day: "2-digit", month: "2-digit", timeZone: "Europe/Zurich" });
export const fmtDateTime = (iso: string) => dt.format(new Date(iso));
export const fmtDate = (iso: string) => d.format(new Date(iso));
export const isOverdue = (iso: string | null, now = new Date()) => !!iso && new Date(iso) < now;

/** «heute 14:30», «gestern», «24.11.»: kurz und eindeutig für Listen. */
export function fmtWhen(iso: string, now = new Date()): string {
  const t = new Date(iso);
  const day = (x: Date) => d.format(x);
  const yest = new Date(now); yest.setDate(now.getDate() - 1);
  const tomorrow = new Date(now); tomorrow.setDate(now.getDate() + 1);
  const time = new Intl.DateTimeFormat("de-CH", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Zurich" }).format(t);
  if (day(t) === day(now)) return `heute ${time}`;
  if (day(t) === day(yest)) return `gestern ${time}`;
  if (day(t) === day(tomorrow)) return `morgen ${time}`;
  return short.format(t);
}

/** «Dreifachturnhalle · Geräteraum»: Areal-Ebene weglassen, wenn es nur ein Areal gibt. */
export function locationPath(id: string, all: Location[]): string {
  const byId = new Map(all.map((l) => [l.id, l]));
  const sites = all.filter((l) => l.type === "site" && !l.archivedAt).length;
  const parts: string[] = [];
  for (let l = byId.get(id); l; l = l.parentId ? byId.get(l.parentId) : undefined) {
    if (l.type === "site" && sites <= 1) break;
    parts.unshift(l.name);
  }
  return parts.join(" · ");
}
export const locationCode = (id: string, all: Location[]) => all.find((l) => l.id === id)?.code ?? "";
