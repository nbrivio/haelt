"use client";
import { useEffect, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { access, supabase, type Access } from "@/lib/auth";

/**
 * Vor der App: ohne Anmeldung geht es auf /login. Bis das feststeht, zeigt die App nichts,
 * damit keine Daten des Geräts kurz aufblitzen.
 */
export function AuthGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const [state, setState] = useState<Access | "checking">("checking");

  useEffect(() => {
    let alive = true;
    access().then((a) => { if (alive) setState(a); });
    const sub = supabase()?.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT" && alive) setState("signedOut");
    });
    return () => { alive = false; sub?.data.subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    if (state !== "signedOut") return;
    const here = `${window.location.pathname}${window.location.search}`;
    router.replace(here === "/" ? "/login/" : `/login/?weiter=${encodeURIComponent(here)}`);
  }, [state, path, router]);

  if (state === "locked") {
    return (
      <main className="grid min-h-dvh place-items-center bg-stage px-6 text-center text-stage-text">
        <p className="max-w-sm text-[16px]">Zugang nicht eingerichtet.</p>
      </main>
    );
  }
  if (state === "open" || state === "signedIn") return <>{children}</>;
  return <main aria-busy="true" className="min-h-dvh bg-stage" />;
}
