import type { Location } from "@haelt/domain";

const dt = new Intl.DateTimeFormat("de-CH", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Zurich" });
const d = new Intl.DateTimeFormat("de-CH", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Zurich" });
export const fmtDateTime = (iso: string) => dt.format(new Date(iso));
export const fmtDate = (iso: string) => d.format(new Date(iso));
export const isOverdue = (iso: string | null, now = new Date()) => !!iso && new Date(iso) < now;

/** «Dreifachturnhalle · Geräteraum»: Standort-Ebene weglassen, wenn es nur einen Standort gibt. */
export function locationPath(id: string, all: Location[]): string {
  const byId = new Map(all.map((l) => [l.id, l]));
  const sites = all.filter((l) => l.type === "site").length;
  const parts: string[] = [];
  for (let l = byId.get(id); l; l = l.parentId ? byId.get(l.parentId) : undefined) {
    if (l.type === "site" && sites <= 1) break;
    parts.unshift(l.name);
  }
  return parts.join(" · ");
}
