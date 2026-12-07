"use client";
import type { ReactNode } from "react";
import { Segmented } from "@/components/ui";
import { StageKopf } from "@/components/stage-kopf";

/**
 * Bereiche mit mehreren Seiten (ADR 0030): ein Umschalter oben statt verstreuter Knöpfe.
 * Areal = Orte, Dinge und wer dafür kommt; Bericht = Monat, Winterdienst, Export (Leitung).
 * Jede Seite hat genau ein Zuhause, festgehalten in `lib/seitenplan.ts` (ADR 0037).
 */
export function ArealTabs({ current, tone = "paper", className = "mb-5" }: { current: "orte" | "anlaesse" | "inventar" | "lager" | "firmen"; /** «stage» im dunklen Kopf von «Orte», wie bei den Aufgaben. */ tone?: "paper" | "stage"; className?: string }) {
  return (
    <div className={`${className} overflow-x-auto [scrollbar-width:none]`}>
      <Segmented fill tone={tone} label="Areal" value={current} hrefFor={(v) => ({ orte: "/areal", anlaesse: "/anlaesse", inventar: "/inventar", lager: "/lager", firmen: "/firmen" })[v]}
        options={[["orte", "Orte"], ["anlaesse", "Anlässe"], ["inventar", "Inventar"], ["lager", "Lager"], ["firmen", "Firmen"]]} />
    </div>
  );
}

export function BerichtTabs({ current, tone = "stage" }: { current: "monat" | "winterdienst" | "export"; tone?: "paper" | "stage" }) {
  return (
    <div className="overflow-x-auto [scrollbar-width:none] max-md:w-full">
      <Segmented fill tone={tone} label="Bericht" value={current} hrefFor={(v) => ({ monat: "/auswertung", winterdienst: "/auswertung/winterdienst", export: "/export" })[v]}
        options={[["monat", "Monat"], ["winterdienst", "Winterdienst"], ["export", "Export"]]} />
    </div>
  );
}

/** Kopf des Bereichs Bericht: derselbe dunkle Kopf wie Aufgaben und Areal (System 2.1). */
export function BerichtKopf({ current, title, eyebrow, actions, meta }: { current: "monat" | "winterdienst" | "export"; title: string; eyebrow?: ReactNode; actions?: ReactNode; meta?: ReactNode }) {
  return <StageKopf title={title} eyebrow={eyebrow} actions={actions} meta={meta} tabs={<BerichtTabs current={current} />} />;
}
