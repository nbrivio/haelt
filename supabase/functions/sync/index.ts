// a—real · Server-Funktion «sync» (ADR 0020). Die Logik steckt in bundle.js, gebaut aus packages/server
// mit `npm run build:functions` (dieselbe Logik wie auf dem Gerät). Nicht von Hand ändern.
import postgres from "npm:postgres@3.4.10";
import { createSyncHandler, DEFAULT_ORIGINS } from "../_shared/bundle.js";

const url = Deno.env.get("SUPABASE_URL")!;
const apikey = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ?? "";
const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false, max: 3, idle_timeout: 20 });

async function verify(token: string): Promise<string | null> {
  const res = await fetch(`${url}/auth/v1/user`, { headers: { Authorization: `Bearer ${token}`, apikey } });
  if (!res.ok) return null;
  const user = await res.json();
  return typeof user?.id === "string" ? user.id : null;
}

const origins = (Deno.env.get("ALLOWED_ORIGINS") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
Deno.serve(createSyncHandler({ sql, verify, allowedOrigins: origins.length ? origins : DEFAULT_ORIGINS }));
