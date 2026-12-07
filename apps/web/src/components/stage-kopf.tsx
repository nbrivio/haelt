"use client";
import type { ReactNode } from "react";

/**
 * Ein Seitenkopf für alle Bereiche (System 2.1, Audit 1.18 Nr. 12): tiefgrün, oben eine Zeile Kontext
 * (Datum oder Ort), dann Titel und Zeichen, darunter Umschalter und Zahlen. Gleiche Ränder wie der Inhalt.
 * `children` schliesst direkt an (die Bühne auf «Areal»).
 */
export function StageKopf({ title, eyebrow, actions, tabs, meta, after, children }: {
  title: string; eyebrow?: ReactNode; actions?: ReactNode; tabs?: ReactNode; meta?: ReactNode; after?: ReactNode; children?: ReactNode;
}) {
  return (
    <section className="bg-stage pt-3 text-stage-text">
      <div className="mx-auto max-w-6xl px-4 md:px-6 lg:px-8">
        <p className="min-h-[1.45em] text-[13.5px] text-stage-dim">{eyebrow ?? " "}</p>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
          <h1 className="min-w-0 font-display text-[38px] font-normal leading-none tracking-[-0.035em] md:text-[48px]">{title}</h1>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
        {(tabs || meta) && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
            {tabs}
            {meta && <div className="tnum text-[14.5px] text-stage-muted">{meta}</div>}
          </div>
        )}
        {after}
        <div className="pb-6 md:pb-7" />
      </div>
      {children && <div className="mx-auto max-w-6xl pb-2">{children}</div>}
    </section>
  );
}

/** Inhalt unter dem dunklen Kopf, mit den Rändern der übrigen Seiten. */
export function KopfInhalt({ children }: { children: ReactNode }) {
  return <div className="ar-page mx-auto w-full max-w-6xl px-4 pb-28 pt-6 md:px-6 md:pb-16 md:pt-8 lg:px-8">{children}</div>;
}
