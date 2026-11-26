"use client";
import { useEffect } from "react";

/** Fängt Fehler einer Seite ab: die Arbeit auf dem Gerät bleibt erhalten, die Seite lässt sich neu laden. */
export default function PageError({ error, reset }: { error: Error & { digest?: string }; reset(): void }) {
  useEffect(() => { console.error(error); }, [error]);
  return (
    <div role="alert" className="mx-auto mt-10 max-w-xl rounded-lg border border-line bg-surface p-6">
      <h1 className="text-[22px] font-bold tracking-[-0.02em]">Das hat nicht geklappt</h1>
      <p className="mt-2 text-muted">Diese Ansicht konnte nicht angezeigt werden. Was du erfasst hast, liegt weiter auf diesem Gerät.</p>
      <div className="mt-5 flex flex-wrap gap-2">
        <button type="button" onClick={reset} className="inline-flex min-h-12 items-center rounded-full bg-primary px-5 text-[15px] font-semibold text-on-primary">Nochmals versuchen</button>
        {/* Bewusst ein voller Seitenwechsel: nach einem Fehler startet die App sauber neu. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/" className="inline-flex min-h-12 items-center rounded-full border border-control px-5 text-[15px] font-semibold hover:bg-selected">Zu Heute</a>
      </div>
    </div>
  );
}
