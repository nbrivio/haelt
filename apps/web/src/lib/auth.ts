import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Anmeldung über Supabase (ADR 0019). Die App ist ein statischer Export; geprüft wird im Browser,
 * geschützt sind die Daten auf dem Server über RLS. Die App-Hülle selbst ist öffentlich abrufbar.
 *
 * Ohne die öffentlichen Werte gilt: in der Entwicklung offen, im ausgelieferten Build gesperrt.
 */
const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";

export const authConfigured = url.startsWith("https://") && key.length > 20;
/** Ohne Einrichtung: nur in der Entwicklung offen. */
export const authOpenForDev = !authConfigured && process.env.NODE_ENV !== "production";

let client: SupabaseClient | null = null;
export function supabase(): SupabaseClient | null {
  if (!authConfigured || typeof window === "undefined") return null;
  client ??= createClient(url, key, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: "a-real.anmeldung" },
  });
  return client;
}

export type Access = "open" | "signedIn" | "signedOut" | "locked";

/**
 * Darf die App öffnen? Ohne Netz zählt eine früher gespeicherte Anmeldung, auch wenn sie abgelaufen ist:
 * das Gerät war angemeldet, und die Daten liegen ohnehin auf ihm. Lesen vom Server geht erst wieder mit gültiger Sitzung.
 */
export async function access(): Promise<Access> {
  if (authOpenForDev) return "open";
  const sb = supabase();
  if (!sb) return "locked";
  const { data } = await sb.auth.getSession();
  if (data.session) return "signedIn";
  if (typeof navigator !== "undefined" && !navigator.onLine && hasStoredSession()) return "signedIn";
  return "signedOut";
}

function hasStoredSession(): boolean {
  try { return !!window.localStorage.getItem("a-real.anmeldung"); } catch { return false; }
}

export type SignInError = "daten" | "netz" | "gesperrt" | "einrichtung";

export async function signIn(email: string, password: string): Promise<{ ok: true } | { ok: false; error: SignInError }> {
  const sb = supabase();
  if (!sb) return { ok: false, error: "einrichtung" };
  try {
    const { error } = await sb.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    if (!error) return { ok: true };
    if (error.status === 429) return { ok: false, error: "gesperrt" };
    return { ok: false, error: "daten" };
  } catch {
    return { ok: false, error: "netz" };
  }
}

/** Abmelden beendet die Sitzung auf diesem Gerät. Erfasstes bleibt vorerst auf dem Gerät (bis zur Synchronisation). */
export async function signOut(): Promise<void> {
  const sb = supabase();
  if (!sb) return;
  await sb.auth.signOut({ scope: "local" }).catch(() => undefined);
}

/** Ziel nach der Anmeldung: nur Pfade dieser App, nie die Anmeldung selbst. */
export function safeNext(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\") || next.startsWith("/login")) return "/";
  return next;
}
