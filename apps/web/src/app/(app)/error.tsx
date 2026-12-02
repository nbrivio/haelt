"use client";
import { useEffect } from "react";
import { Szene } from "@/components/szene";

/** Fängt Fehler einer Seite ab: die Arbeit auf dem Gerät bleibt erhalten, die Seite lässt sich neu laden. */
export default function PageError({ error, reset }: { error: Error & { digest?: string }; reset(): void }) {
  useEffect(() => { console.error(error); }, [error]);
  const offline = typeof navigator !== "undefined" && !navigator.onLine;
  return (
    <div role="alert" className="ar-in mx-auto mt-6 flex max-w-xl flex-col items-center px-6 text-center">
      <Szene motiv={offline ? "funkloch" : "leiter"} className="mb-4" />
      <h1 className="font-display text-[30px] leading-tight tracking-[-0.02em]">{offline ? "Funkloch" : "Da klemmt etwas"}</h1>
      <p className="mt-2 text-muted">{offline ? "Diese Ansicht braucht Netz. Was du erfasst hast, liegt sicher auf diesem Gerät und geht später raus." : "Diese Ansicht hat sich verhakt. Was du erfasst hast, liegt sicher auf diesem Gerät."}</p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <button type="button" onClick={reset} className="inline-flex min-h-12 items-center rounded-full bg-primary px-5 text-[14.5px] font-semibold text-on-primary">Nochmals versuchen</button>
        {/* Bewusst ein voller Seitenwechsel: nach einem Fehler startet die App sauber neu. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/" className="inline-flex min-h-12 items-center rounded-full border border-control px-5 text-[14.5px] font-semibold hover:bg-selected">Zum Start</a>
      </div>
    </div>
  );
}
