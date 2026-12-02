import { Szene } from "@/components/szene";

/** Unbekannte Adresse (ADR 0030): freundlich, mit einem Weg zurück. Statisch, ohne App-Daten. */
export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-canvas px-6 text-center text-ink">
      <Szene motiv="besen" className="mb-4" />
      <h1 className="font-display text-[34px] leading-tight tracking-[-0.025em]">Hier muss gefegt werden</h1>
      <p className="mt-2 max-w-md text-muted">Diese Seite gibt es nicht oder nicht mehr. Vielleicht wurde sie beim letzten Aufräumen weggeräumt.</p>
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
      <a href="/" className="mt-6 inline-flex min-h-12 items-center rounded-full bg-primary px-6 text-[14.5px] font-semibold text-on-primary">Zum Start</a>
    </main>
  );
}
