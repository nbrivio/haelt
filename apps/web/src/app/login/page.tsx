"use client";
import { Suspense, useEffect, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { access, safeNext, signIn, type SignInError } from "@/lib/auth";
import { ArealPunkte } from "@/components/areal-punkte";
import { Icon } from "@/components/ui";

const errors: Record<SignInError, string> = {
  daten: "E-Mail oder Passwort stimmt nicht.",
  gesperrt: "Zu viele Versuche. Bitte in ein paar Minuten nochmals.",
  netz: "Keine Verbindung. Anmelden geht nur mit Netz.",
  einrichtung: "Zugang nicht eingerichtet.",
};

/** Feld als feine Linie, Beschriftung darüber. */
const field = "block w-full border-0 border-b border-line bg-transparent px-0 pb-3 pt-1 text-[17px] text-ink placeholder:text-muted/60 transition-colors duration-[120ms] focus:border-ink focus:outline-none focus-visible:outline-none";
const label = "block text-[13.5px] font-medium text-muted";

/** Anmeldung pro Person mit E-Mail und Passwort (ADR 0019). Konten legt die Leitung an; es gibt keine Selbstregistrierung. */
function Form() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("weiter"));
  const [error, setError] = useState<SignInError | null>(null);
  const [busy, setBusy] = useState(false);

  // Schon angemeldet: direkt weiter.
  useEffect(() => {
    access().then((a) => { if (a === "signedIn" || a === "open") router.replace(next); });
  }, [router, next]);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    const res = await signIn(String(form.get("email") ?? ""), String(form.get("passwort") ?? ""));
    if (res.ok) { router.replace(next); return; }
    setError(res.error);
    setBusy(false);
  }

  return (
    <form onSubmit={submit} className="mt-12 grid gap-8">
      <label className="block">
        <span className={label}>E-Mail</span>
        <input className={field} name="email" type="email" inputMode="email" placeholder="name@schule.ch" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} required autoFocus />
      </label>
      <label className="block">
        <span className={label}>Passwort</span>
        <input className={field} name="passwort" type="password" autoComplete="current-password" required />
      </label>
      {error && <p role="alert" className="-mt-3 text-[14.5px] font-semibold text-hazard">{errors[error]}</p>}
      <div className="mt-1 flex flex-wrap items-center gap-x-6 gap-y-4">
        <button type="submit" disabled={busy} className="inline-flex min-h-14 min-w-40 items-center justify-center gap-2 rounded-md bg-stage px-7 text-[16px] font-semibold text-stage-text transition-[background-color,transform] duration-[120ms] hover:bg-stage-2 active:scale-[0.98] disabled:opacity-60 dark:bg-lime dark:text-on-lime dark:hover:bg-lime-hover">
          {busy ? "Einen Moment" : <>Anmelden<Icon name="arrow-right" size={20} /></>}
        </button>
      </div>
      <p className="flex items-start gap-2 text-[13.5px] leading-snug text-muted">
        <span aria-hidden className="font-mono">↳</span>
        <span>Kein Konto? Die Leitung deines Teams richtet es ein.</span>
      </p>
    </form>
  );
}

/** Gestrichelte Hilfslinie wie auf einem Plan. */
const dash = "border-dashed border-ink/15 dark:border-stage-text/15";

export default function LoginPage() {
  return (
    <main className="min-h-dvh bg-canvas text-ink lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)] lg:gap-4 lg:p-4">
      {/* Bild: auf dem Handy oben als Band, ab Desktop rechts als grosse Fläche */}
      <section aria-label="Areal" className="relative order-2 h-[36dvh] min-h-64 overflow-hidden bg-stage lg:h-auto lg:min-h-[calc(100dvh-2rem)] lg:rounded-[20px]">
        <ArealPunkte className="absolute inset-0 h-full w-full" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 hidden items-end justify-between gap-4 bg-gradient-to-t from-stage from-30% to-transparent p-8 pt-24 font-mono text-[12px] uppercase tracking-[0.08em] text-stage-muted lg:flex">
          <span>47.5002 N · 9.3972 E</span>
          <span>Demo-Areal, schematisch</span>
        </div>
      </section>

      <div className={`relative order-1 mx-auto flex w-full max-w-[36rem] flex-col pb-[max(env(safe-area-inset-bottom),32px)] pt-[max(env(safe-area-inset-top),24px)] lg:min-h-[calc(100dvh-2rem)] lg:border-x lg:py-10 ${dash}`}>
        <div className={`border-b px-6 pb-6 lg:px-12 ${dash}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/logos/wordmark-ground.svg" alt="a—real" width={104} height={29} className="dark:hidden" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/logos/wordmark-concrete.svg" alt="" width={104} height={29} className="hidden dark:block" />
        </div>

        <div className="mt-10 px-6 lg:my-auto lg:px-12">
          <p className="flex items-center gap-2 font-mono text-[12.5px] text-muted"><span aria-hidden className="h-2 w-2 bg-stage dark:bg-lime" />Zugang</p>
          <h1 className="mt-4 font-display text-[42px] font-normal leading-[0.95] tracking-[-0.035em] lg:text-[62px]">Anmelden</h1>
          <p className="mt-5 max-w-sm text-[16px] leading-relaxed text-muted">Mit der E-Mail-Adresse, die für dich im Team eingetragen ist.</p>
          <Suspense fallback={null}><Form /></Suspense>
        </div>

        <div className={`mt-12 hidden border-t px-6 pt-6 font-mono text-[12px] text-muted lg:block lg:px-12 ${dash}`}>a-real.ryse-solutions.ch</div>
      </div>
    </main>
  );
}
