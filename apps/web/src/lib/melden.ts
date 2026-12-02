/**
 * Meldung von aussen (ADR 0022): ohne Konto, nur über den QR-Schlüssel eines Orts.
 * Spricht ausschliesslich mit der Server-Funktion «melden»; nie mit der Datenbank.
 */
const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
export const meldenReady = url.startsWith("https://") && key.length > 20;
const endpoint = `${url}/functions/v1/melden`;
const headers = { apikey: key, "Content-Type": "application/json" };

export interface Place { org: string; name: string; code: string; building: string | null }
export interface Status { found: boolean; state?: "received" | "inProgress" | "done" | "closed"; location?: string; kind?: string | null; createdAt?: string; updatedAt?: string }

export async function place(t: string): Promise<Place | null | "error"> {
  try {
    const res = await fetch(`${endpoint}?t=${encodeURIComponent(t)}`, { headers });
    if (res.status === 404) return null;
    if (!res.ok) return "error";
    return (await res.json()) as Place;
  } catch { return "error"; }
}

export type SendError = "limit" | "photo" | "unknown" | "net" | "input";
export async function send(body: { t: string; kind: string; description: string; contact: string | null; photo: { data: string } | null; website: string }): Promise<{ ok: true; status: string } | { ok: false; error: SendError }> {
  try {
    const res = await fetch(endpoint, { method: "POST", headers, body: JSON.stringify(body) });
    if (res.status === 201) return { ok: true, status: ((await res.json()) as { status: string }).status };
    if (res.status === 429) return { ok: false, error: "limit" };
    if (res.status === 404) return { ok: false, error: "unknown" };
    const e = ((await res.json().catch(() => ({}))) as { error?: string }).error;
    return { ok: false, error: e === "photo" ? "photo" : res.status === 400 ? "input" : "net" };
  } catch { return { ok: false, error: "net" }; }
}

export async function status(s: string): Promise<Status | "error"> {
  try {
    const res = await fetch(`${endpoint}?s=${encodeURIComponent(s)}`, { headers });
    if (!res.ok) return "error";
    return (await res.json()) as Status;
  } catch { return "error"; }
}

export async function toBase64(b: Blob): Promise<string> {
  const buf = new Uint8Array(await b.arrayBuffer());
  let s = "";
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(s);
}

/** Adresse für Etiketten: immer die öffentliche App, auch wenn die Leitung lokal druckt. */
export const reportUrl = (token: string) => `https://a-real.ryse-solutions.ch/melden/?t=${token}`;
