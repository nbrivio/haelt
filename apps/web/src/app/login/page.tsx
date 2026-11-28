"use client";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";

const field = "block min-h-14 w-full rounded-md border border-stage-line bg-stage-2 px-4 text-[17px] text-stage-text placeholder:text-stage-dim focus-visible:outline-lime";
const errors: Record<string, string> = {
  daten: "Benutzername oder Passwort stimmt nicht.",
  einrichtung: "Zugang nicht eingerichtet.",
};

/** Anmeldung vor der App (ADR 0018). Ein gewöhnliches Formular: funktioniert ohne Skript und mit Passwortmanager. */
function Form() {
  const params = useSearchParams();
  const error = errors[params.get("fehler") ?? ""];
  return (
    <form method="post" action="/api/login" className="mt-8 grid gap-4">
      <input type="hidden" name="weiter" value={params.get("weiter") ?? ""} />
      <label className="block">
        <span className="mb-1.5 block text-[14px] text-stage-muted">Benutzername</span>
        <input className={field} name="benutzer" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} required autoFocus />
      </label>
      <label className="block">
        <span className="mb-1.5 block text-[14px] text-stage-muted">Passwort</span>
        <input className={field} name="passwort" type="password" autoComplete="current-password" required />
      </label>
      {error && <p role="alert" className="text-[15px] font-semibold text-hazard">{error}</p>}
      <button type="submit" className="mt-2 inline-flex min-h-16 items-center justify-center rounded-full bg-lime px-9 text-[19px] font-semibold text-[#0A2724] transition-colors duration-[120ms] hover:bg-lime-hover">Anmelden</button>
    </form>
  );
}

export default function LoginPage() {
  return (
    <main className="min-h-dvh bg-stage text-stage-text">
      <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 pb-[max(env(safe-area-inset-bottom),24px)] pt-[max(env(safe-area-inset-top),20px)] md:justify-center md:py-12">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/logos/wordmark-concrete.svg" alt="a—real" width={96} height={27} className="mb-10" />
        <h1 className="font-display text-[44px] font-normal leading-none tracking-[-0.035em] md:text-[60px]">Anmelden</h1>
        <Suspense fallback={null}><Form /></Suspense>
      </div>
    </main>
  );
}
