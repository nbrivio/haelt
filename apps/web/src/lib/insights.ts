import type { AreaEvent, Location } from "@a-real/domain";
import type { WeatherAlert } from "@a-real/data";
import type { OpenEntry } from "@/lib/open";

/**
 * «Heute wichtig» auf Start (ADR 0040): höchstens eine Handvoll Hinweise, nach Dringlichkeit geordnet.
 * Nur was heute eine Entscheidung braucht: Gefahr, Wetter, Überfälliges, Anlässe von heute, neue Meldungen, Nachbestellen.
 * Jeder Hinweis führt an den Ort, an dem man etwas tut.
 */
export interface Insight {
  key: string;
  tone: "danger" | "warn" | "info";
  kind: "danger" | "weather" | "overdue" | "event" | "issue" | "stock";
  title: string;
  detail: string;
  href?: string;
  alert?: WeatherAlert;
}

const hhmm = (iso: string) => new Date(iso).toLocaleTimeString("de-CH", { hour: "2-digit", minute: "2-digit" });

export function buildInsights({ entries, alerts, events, locations, now, lead }: {
  entries: OpenEntry[]; alerts: WeatherAlert[]; events: AreaEvent[]; locations: Location[]; now: Date; lead: boolean;
}): Insight[] {
  const out: Insight[] = [];
  const urgent = entries.filter((e) => e.group === "now");
  if (urgent.length === 1) out.push({ key: "now", kind: "danger", tone: "danger", title: "Gefahr offen", detail: `${urgent[0]!.title} · ${urgent[0]!.code}`, href: urgent[0]!.href });
  else if (urgent.length > 1) out.push({ key: "now", kind: "danger", tone: "danger", title: `${urgent.length} mal sofort`, detail: `${urgent[0]!.title} und ${urgent.length - 1} ${urgent.length === 2 ? "weiteres" : "weitere"}`, href: "/offen" });

  // Wetter, das heute früh zählt oder gefährlich ist, kommt vor allem anderen ausser Gefahr
  const early = (a: WeatherAlert) => a.dayIndex === 0 && (a.kind === "snow" || a.kind === "frost") && now.getHours() < 10;
  const first = alerts.filter((a) => early(a) || a.severity === "danger").sort((a, b) => a.dayIndex - b.dayIndex);
  const later = alerts.filter((a) => !first.includes(a)).sort((a, b) => a.dayIndex - b.dayIndex);
  const weather = (a: WeatherAlert): Insight => ({ key: `w-${a.kind}-${a.date}`, kind: "weather", tone: a.severity === "danger" ? "danger" : "warn", title: a.title, detail: a.suggestion, alert: a });
  out.push(...first.map(weather));

  const overdue = entries.filter((e) => e.group === "overdue").sort((a, b) => a.sort - b.sort);
  if (overdue.length) out.push({ key: "overdue", kind: "overdue", tone: "warn", title: `${overdue.length} überfällig`, detail: `am längsten: ${overdue[0]!.title}${overdue[0]!.when ? `, ${overdue[0]!.when}` : ""}`, href: "/offen" });

  const day = now.toDateString();
  const today = events.filter((e) => !e.cancelledAt && new Date(e.startsAt).toDateString() === day && new Date(e.endsAt) > now).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  if (today.length) {
    const e = today[0]!;
    const place = locations.find((l) => l.id === e.locationId)?.name ?? "";
    out.push({ key: "events", kind: "event", tone: "info", title: today.length === 1 ? `Heute ${hhmm(e.startsAt)} ${e.title}` : `${today.length} Anlässe heute`,
      detail: today.length === 1 ? [place, e.organizer].filter(Boolean).join(" · ") || "Anlass auf dem Areal" : `zuerst ${hhmm(e.startsAt)} ${e.title}`, href: "/anlaesse" });
  }

  const fresh = lead ? entries.filter((e) => e.kind === "issue" && e.group === "new") : [];
  if (fresh.length) out.push({ key: "issues", kind: "issue", tone: "info", title: `${fresh.length} neu gemeldet`, detail: fresh[0]!.title + (fresh.length > 1 ? ` und ${fresh.length - 1} ${fresh.length === 2 ? "weitere" : "weitere"}` : ""), href: fresh.length === 1 ? fresh[0]!.href : "/offen" });

  out.push(...later.map(weather));

  const stock = entries.find((e) => e.kind === "stock");
  if (stock) out.push({ key: "stock", kind: "stock", tone: "info", title: "Nachbestellen", detail: stock.meta.filter(Boolean).join(" · ") || "Material unter dem Minimum", href: stock.href });
  return out;
}
