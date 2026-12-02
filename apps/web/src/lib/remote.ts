import type { Remote } from "@a-real/data";
import { supabase } from "./auth";

/**
 * Verbindung zum Server über supabase-js (ADR 0020). Lesen über RLS mit der Anmeldung der Person,
 * Schreiben ausschliesslich über die Server-Funktion «sync».
 */
export function supabaseRemote(): Remote | null {
  const sb = supabase();
  if (!sb) return null;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
  return {
    async push(orgId, operations) {
      const { data } = await sb.auth.getSession();
      const token = data.session?.access_token;
      if (!token) throw new Error("Anmeldung abgelaufen");
      const res = await fetch(`${url}/functions/v1/sync`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, apikey: key, "Content-Type": "application/json" },
        body: JSON.stringify({ orgId, operations }),
      });
      if (res.status === 401) throw new Error("Anmeldung abgelaufen");
      if (!res.ok) throw new Error(`Server antwortet nicht (${res.status})`);
      return ((await res.json()) as { results: Awaited<ReturnType<Remote["push"]>> }).results;
    },
    async pull(table, orgId, since, offset, limit) {
      let q = sb.from(table).select("*");
      q = table === "organizations" ? q.eq("id", orgId) : q.eq("org_id", orgId);
      if (since) q = q.gte("updated_at", since);
      const { data, error } = await q.order("updated_at").order("id").range(offset, offset + limit - 1);
      if (error) throw new Error(error.message);
      return (data ?? []) as Record<string, unknown>[];
    },
    async uploadPhoto(path, blob) {
      const { error } = await sb.storage.from("fotos").upload(path, blob, { upsert: false, contentType: blob.type || "image/jpeg" });
      // Schon vorhanden (erneuter Versuch nach Abbruch) gilt als erledigt.
      if (error && !/exists|duplicate|409/i.test(`${error.message} ${(error as { statusCode?: string }).statusCode ?? ""}`)) throw new Error(error.message);
    },
    async downloadPhoto(path) {
      const { data, error } = await sb.storage.from("fotos").download(path);
      return error ? undefined : data ?? undefined;
    },
  };
}

export interface Membership { userId: string; orgId: string; memberId: string }
const KEY = "a-real.konto";

/**
 * Zu welchem Team gehört das Konto? Online aus der Datenbank (RLS: nur die eigenen Mitgliedschaften),
 * ohne Netz aus dem letzten bekannten Stand auf dem Gerät.
 */
export async function membership(): Promise<Membership | null | "offline"> {
  const sb = supabase();
  if (!sb) return null;
  const { data: s } = await sb.auth.getSession();
  const userId = s.session?.user.id ?? readStored()?.userId;
  if (!userId) return null;
  if (typeof navigator !== "undefined" && !navigator.onLine) return readStored()?.userId === userId ? readStored()! : "offline";
  const { data, error } = await sb.from("members").select("org_id, id").eq("user_id", userId).eq("active", true).limit(1);
  if (error) {
    const stored = readStored();
    return stored?.userId === userId ? stored : "offline";
  }
  const row = data?.[0] as { org_id: string; id: string } | undefined;
  if (!row) { clearStored(); return null; }
  const m = { userId, orgId: row.org_id, memberId: row.id };
  try { localStorage.setItem(KEY, JSON.stringify(m)); } catch { /* privater Modus */ }
  return m;
}

function readStored(): Membership | null {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? "null"); return v?.userId && v?.orgId && v?.memberId ? v : null; } catch { return null; }
}
function clearStored() { try { localStorage.removeItem(KEY); } catch { /* egal */ } }

/** Demo statt echtem Team (Konto ohne Team, oder bewusst gewählt). Gilt nur auf diesem Gerät. */
export const demoChosen = () => { try { return localStorage.getItem("a-real.demo") === "1"; } catch { return false; } };
export const chooseDemo = (on: boolean) => { try { if (on) localStorage.setItem("a-real.demo", "1"); else localStorage.removeItem("a-real.demo"); } catch { /* egal */ } };

/**
 * Kontakt einer Meldung von aussen (ADR 0031): liegt nur verschlüsselt auf dem Server.
 * Die Leitung liest ihn bei Bedarf; jedes Lesen steht im Prüfpfad. Andere erhalten nichts.
 */
export async function fetchReporterContact(orgId: string, issueId: string): Promise<string | null> {
  const sb = supabase();
  if (!sb) return null;
  const { data, error } = await sb.rpc("reporter_contact", { p_org: orgId, p_issue: issueId });
  return error ? null : ((data as string | null) ?? null);
}
