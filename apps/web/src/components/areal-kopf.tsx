"use client";
import type { ReactNode } from "react";
import { ArealTabs } from "@/components/section-tabs";
import { KopfInhalt, StageKopf } from "@/components/stage-kopf";

type Bereich = "orte" | "anlaesse" | "inventar" | "lager" | "firmen";

/** Kopf des Bereichs Areal (ADR 0030, Nachtrag 1.19): der gemeinsame dunkle Kopf mit dem Umschalter des Bereichs. */
export function ArealKopf({ current, title, eyebrow, actions, meta, children }: {
  current: Bereich; title: string; eyebrow?: ReactNode; actions?: ReactNode; meta?: ReactNode; children?: ReactNode;
}) {
  return <StageKopf title={title} eyebrow={eyebrow} actions={actions} meta={meta} tabs={<ArealTabs current={current} tone="stage" className="max-md:w-full" />}>{children}</StageKopf>;
}

export const ArealInhalt = KopfInhalt;
