/**
 * Geteilte Geräte (ADR 0012): Wer arbeitet gerade? Ohne Server gibt es noch keine Anmeldung;
 * das Gerät merkt sich die Person und fragt je nach Modus erneut.
 */
export type ShareMode = "geteilt" | "schicht" | "persoenlich";
export const SHARE_MODES: { id: ShareMode; label: string; hint: string }[] = [
  { id: "geteilt", label: "Geteilt", hint: "Fragt nach 30 Minuten ohne Bedienung erneut." },
  { id: "schicht", label: "Pro Schicht", hint: "Fragt beim ersten Öffnen am Tag." },
  { id: "persoenlich", label: "Persönlich", hint: "Fragt nie, nur über «Person wechseln»." },
];
export const IDLE_MS = 30 * 60 * 1000;

export interface DeviceSession { personId: string; since: string; activeAt: string }

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

/** Muss das Gerät fragen, wer arbeitet? Reine Funktion, damit sie testbar bleibt. */
export function needsPerson(mode: ShareMode, s: DeviceSession | null, known: string[], now: Date): boolean {
  if (!s || !known.includes(s.personId)) return true;
  if (mode === "persoenlich") return false;
  if (mode === "schicht") return dayKey(new Date(s.since)) !== dayKey(now);
  return now.getTime() - new Date(s.activeAt).getTime() > IDLE_MS;
}

/**
 * Person bestätigt: die Sitzung beginnt neu. Danach darf `needsPerson` in keinem Modus sofort wieder fragen,
 * auch wenn dieselbe Person am nächsten Tag oder nach einer Pause weitermacht.
 */
export const confirmSession = (personId: string, now: Date): DeviceSession => ({ personId, since: now.toISOString(), activeAt: now.toISOString() });

const SESSION_KEY = "a-real.geraet.person";
const MODE_KEY = "a-real.geraet.modus";

export function readSession(): DeviceSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    const s = raw ? (JSON.parse(raw) as DeviceSession) : null;
    return s && typeof s.personId === "string" ? s : null;
  } catch { return null; }
}
export function writeSession(s: DeviceSession | null) {
  try { if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s)); else localStorage.removeItem(SESSION_KEY); } catch { /* privat */ }
}
export function readMode(): ShareMode {
  try { const m = localStorage.getItem(MODE_KEY); return m === "schicht" || m === "persoenlich" ? m : "geteilt"; } catch { return "geteilt"; }
}
export function writeMode(m: ShareMode) { try { localStorage.setItem(MODE_KEY, m); } catch { /* privat */ } }
