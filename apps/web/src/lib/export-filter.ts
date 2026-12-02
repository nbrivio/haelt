import type { ExportFilter } from "./export";

/** Zeitraum und Filter in der Adresse, damit Druckansicht und Export dieselbe Auswahl zeigen. */
export type Period = "month" | "lastMonth" | "year" | "lastYear" | "custom";
const pad = (n: number) => String(n).padStart(2, "0");
export const isoDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export function periodRange(p: Period, now = new Date()): { from: Date; to: Date } {
  const y = now.getFullYear(), m = now.getMonth();
  if (p === "lastMonth") return { from: new Date(y, m - 1, 1), to: new Date(y, m, 1) };
  if (p === "year") return { from: new Date(y, 0, 1), to: new Date(y + 1, 0, 1) };
  if (p === "lastYear") return { from: new Date(y - 1, 0, 1), to: new Date(y, 0, 1) };
  return { from: new Date(y, m, 1), to: new Date(y, m + 1, 1) };
}

export function readFilter(q: URLSearchParams): ExportFilter & { period: Period } {
  const period = (["month", "lastMonth", "year", "lastYear", "custom"] as const).find((x) => x === q.get("z")) ?? "month";
  let { from, to } = periodRange(period);
  if (period === "custom") {
    const a = new Date(`${q.get("von") ?? ""}T00:00`), b = new Date(`${q.get("bis") ?? ""}T00:00`);
    if (!Number.isNaN(a.getTime())) from = a;
    if (!Number.isNaN(b.getTime())) { to = new Date(b); to.setDate(to.getDate() + 1); }
    if (to <= from) { to = new Date(from); to.setDate(to.getDate() + 1); }
  }
  const status = (["all", "open", "done"] as const).find((x) => x === q.get("s")) ?? "all";
  return { period, from, to, place: q.get("ort") || null, person: q.get("p") || null, status };
}

export function writeFilter(f: ExportFilter & { period: Period }): string {
  const q = new URLSearchParams();
  if (f.period !== "month") q.set("z", f.period);
  if (f.period === "custom") { q.set("von", isoDay(f.from)); q.set("bis", isoDay(new Date(f.to.getTime() - 1))); }
  if (f.place) q.set("ort", f.place);
  if (f.person) q.set("p", f.person);
  if (f.status !== "all") q.set("s", f.status);
  return q.toString();
}

export const rangeLabel = (f: ExportFilter) => {
  const last = new Date(f.to.getTime() - 1);
  const d = (x: Date) => x.toLocaleDateString("de-CH", { day: "numeric", month: "long", year: "numeric" });
  if (f.from.getDate() === 1 && f.to.getDate() === 1) {
    const months = (f.to.getFullYear() - f.from.getFullYear()) * 12 + f.to.getMonth() - f.from.getMonth();
    if (months === 1) return f.from.toLocaleDateString("de-CH", { month: "long", year: "numeric" });
    if (months === 12 && f.from.getMonth() === 0) return `Jahr ${f.from.getFullYear()}`;
  }
  return `${d(f.from)} bis ${d(last)}`;
};
