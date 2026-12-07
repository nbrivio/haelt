"use client";
import type { ReactNode } from "react";
import { ArealTabs } from "@/components/section-tabs";

type Bereich = "orte" | "anlaesse" | "inventar" | "lager" | "firmen";

/**
 * Kopf des Bereichs Areal (ADR 0030, Nachtrag 1.19): derselbe dunkle Kopf wie bei «Aufgaben».
 * Oben die Zeile zur Seite, dann Titel und Zeichen, darunter der Umschalter und rechts die Zahlen.
 * `children` schliesst direkt an (die Bühne auf «Orte»).
 */
export function ArealKopf({ current, title, eyebrow, actions, meta, children }: {
  current: Bereich; title: string; eyebrow?: ReactNode; actions?: ReactNode; meta?: ReactNode; children?: ReactNode;
}) {
  return (
    <section className="bg-stage px-5 pt-3 text-stage-text md:px-10">
      <div className="mx-auto max-w-6xl">
        <p className="min-h-[1.45em] text-[13.5px] text-stage-dim">{eyebrow ?? " "}</p>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
          <h1 className="min-w-0 font-display text-[42px] font-normal leading-none tracking-[-0.035em] md:text-[52px]">{title}</h1>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 pb-6 md:pb-7">
          <ArealTabs current={current} tone="stage" className="max-md:w-full" />
          {meta && <p className="tnum text-[14.5px] text-stage-muted">{meta}</p>}
        </div>
      </div>
      {children && <div className="mx-auto max-w-6xl pb-2">{children}</div>}
    </section>
  );
}

/** Inhalt unter dem Kopf, mit den Rändern der übrigen Seiten. */
export function ArealInhalt({ children }: { children: ReactNode }) {
  return <div className="ar-page mx-auto w-full max-w-6xl px-4 pb-28 pt-6 md:px-6 lg:px-8 md:pb-16 md:pt-8">{children}</div>;
}
