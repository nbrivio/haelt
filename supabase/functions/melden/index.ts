// a—real · Server-Funktion «melden» (ADR 0022): Meldungen ohne Konto über den QR an der Tür.
// Die Logik steckt in bundle.js, gebaut aus packages/server mit `npm run build:functions`. Nicht von Hand ändern.
import postgres from "npm:postgres@3.4.10";
import { createMeldenHandler, DEFAULT_ORIGINS } from "../_shared/bundle.js";

const url = Deno.env.get("SUPABASE_URL")!;
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? Deno.env.get("SUPABASE_SECRET_KEY") ?? "";
const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false, max: 2, idle_timeout: 20 });

async function uploadPhoto(path: string, bytes: Uint8Array, mime: string): Promise<boolean> {
  const res = await fetch(`${url}/storage/v1/object/fotos/${path}`, {
    method: "POST", headers: { Authorization: `Bearer ${serviceKey}`, apikey: serviceKey, "Content-Type": mime, "x-upsert": "false" }, body: bytes,
  });
  return res.ok;
}

const origins = (Deno.env.get("ALLOWED_ORIGINS") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
Deno.serve(createMeldenHandler({
  sql, uploadPhoto, allowedOrigins: origins.length ? origins : DEFAULT_ORIGINS,
  // Ohne eigenes Geheimnis: Dienstschlüssel als Zusatz (verlässt den Server nie).
  salt: Deno.env.get("MELDEN_SALT") ?? serviceKey,
}));
