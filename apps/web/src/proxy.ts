import { NextResponse, type NextRequest } from "next/server";
import { GATE_COOKIE, gateOpenForDev, validToken } from "@/lib/gate";

/**
 * Zugang vor jeder Seite (ADR 0018). Ohne gültiges Zeichen geht alles auf /login.
 * Frei bleiben nur die Anmeldung selbst und, über den Matcher, unveränderliche Dateien (Skripte, Schriften, Marke, Service Worker).
 */
export function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const open = pathname === "/login" || pathname === "/api/login";
  if (gateOpenForDev()) return open && pathname === "/login" ? NextResponse.redirect(new URL("/", req.url)) : NextResponse.next();
  const ok = validToken(req.cookies.get(GATE_COOKIE)?.value);
  if (open) return ok && pathname === "/login" ? NextResponse.redirect(new URL("/", req.url)) : NextResponse.next();
  if (ok) return NextResponse.next();
  if (pathname.startsWith("/api/")) return new NextResponse(null, { status: 401 });
  const to = new URL("/login", req.url);
  if (pathname !== "/") to.searchParams.set("weiter", `${pathname}${search}`);
  return NextResponse.redirect(to);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|brand/|sw\\.js|icon\\.svg|manifest\\.webmanifest).*)"],
};
