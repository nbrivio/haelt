import { NextResponse, type NextRequest } from "next/server";
import { checkCredentials, GATE_COOKIE, GATE_DAYS, gateConfigured, issueToken, safeNext } from "@/lib/gate";

/** Anmeldung: prüft Benutzername und Passwort gegen die Umgebung und setzt ein signiertes Zeichen (nur HTTP, 30 Tage). */
export async function POST(req: NextRequest) {
  const form = await req.formData().catch(() => null);
  const user = String(form?.get("benutzer") ?? "");
  const password = String(form?.get("passwort") ?? "");
  const next = safeNext(String(form?.get("weiter") ?? ""));
  const back = (code: string) => {
    const to = new URL("/login", req.url);
    to.searchParams.set("fehler", code);
    if (next !== "/") to.searchParams.set("weiter", next);
    return NextResponse.redirect(to, 303);
  };
  if (!gateConfigured()) return back("einrichtung");
  if (!checkCredentials(user, password)) {
    // Bremst Raten; ersetzt keine Sperre nach Fehlversuchen.
    await new Promise((r) => setTimeout(r, 700));
    return back("daten");
  }
  const res = NextResponse.redirect(new URL(next, req.url), 303);
  res.cookies.set(GATE_COOKIE, issueToken(), { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: GATE_DAYS * 86_400 });
  return res;
}
