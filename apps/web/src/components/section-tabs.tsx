"use client";
import { Segmented } from "@/components/ui";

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

export function BerichtTabs({ current }: { current: "monat" | "winterdienst" | "export" }) {
  return (
    <div className="mb-5 overflow-x-auto [scrollbar-width:none]">
      <Segmented label="Bericht" value={current} hrefFor={(v) => ({ monat: "/auswertung", winterdienst: "/auswertung/winterdienst", export: "/export" })[v]}
        options={[["monat", "Monat"], ["winterdienst", "Winterdienst"], ["export", "Export"]]} />
    </div>
  );
}
