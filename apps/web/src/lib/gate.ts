import { createHash, createHmac, timingSafeEqual } from "node:crypto";

/**
 * Zugang vor der ganzen App (ADR 0018): ein Benutzername und ein Passwort aus der Umgebung, keine Benutzerverwaltung.
 * Läuft nur auf dem Server (Proxy und Route Handler). Das Passwort steht nie im Code und nie im Client.
 * Wer in der App arbeitet, klärt weiterhin «Wer arbeitet?»; mit Supabase wird dieser Zugang durch die Anmeldung pro Person ersetzt.
 */
export const GATE_COOKIE = "ar_zugang";
export const GATE_DAYS = 30;

const env = () => ({ user: process.env.AREAL_LOGIN_USER?.trim() ?? "", password: process.env.AREAL_LOGIN_PASSWORD ?? "" });
const sha = (s: string) => createHash("sha256").update(s).digest();
/** Vergleich ohne Zeitunterschied, auch bei ungleicher Länge. */
const same = (a: string, b: string) => timingSafeEqual(sha(a), sha(b));

/** Sind Benutzername und Passwort gesetzt? Mindestlänge, damit kein leerer oder Ein-Zeichen-Zugang live geht. */
export function gateConfigured(): boolean {
  const { user, password } = env();
  return user.length > 0 && password.length >= 10;
}
/** Ohne Zugangsdaten: im ausgelieferten Build gesperrt, in der Entwicklung offen. */
export const gateOpenForDev = () => !gateConfigured() && process.env.NODE_ENV !== "production";

export function checkCredentials(user: string, password: string): boolean {
  if (!gateConfigured()) return false;
  const e = env();
  // Beide prüfen, bevor entschieden wird.
  const u = same(user.trim().toLowerCase(), e.user.toLowerCase());
  const p = same(password, e.password);
  return u && p;
}

/** Der Schlüssel hängt an den Zugangsdaten: ein neues Passwort meldet alle Geräte ab. */
const key = () => { const e = env(); return sha(`a-real|${e.user}|${e.password}`); };
const mac = (exp: string) => createHmac("sha256", key()).update(exp).digest("base64url");

export function issueToken(now = Date.now()): string {
  const exp = String(now + GATE_DAYS * 86_400_000);
  return `${exp}.${mac(exp)}`;
}
export function validToken(token: string | undefined, now = Date.now()): boolean {
  if (!token || !gateConfigured()) return false;
  const [exp, sig] = token.split(".");
  if (!exp || !sig || !/^\d{10,16}$/.test(exp)) return false;
  return same(sig, mac(exp)) && Number(exp) > now;
}

/** Ziel nach der Anmeldung: nur Pfade dieser App. */
export function safeNext(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\") || next.startsWith("/login") || next.startsWith("/api/")) return "/";
  return next;
}
