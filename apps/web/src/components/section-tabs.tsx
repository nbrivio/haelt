"use client";
import { Segmented } from "@/components/ui";

/**
 * Bereiche mit mehreren Seiten (ADR 0030): ein Umschalter oben statt verstreuter Knöpfe.
 * Areal = Orte und Dinge; Bericht = Monat, Winterdienst, Export (Leitung).
 */
export function ArealTabs({ current }: { current: "orte" | "anlaesse" | "inventar" | "lager" }) {
  return (
    <div className="mb-5 overflow-x-auto [scrollbar-width:none]">
      <Segmented label="Areal" value={current} hrefFor={(v) => ({ orte: "/areal", anlaesse: "/anlaesse", inventar: "/inventar", lager: "/lager" })[v]}
        options={[["orte", "Orte"], ["anlaesse", "Anlässe"], ["inventar", "Inventar"], ["lager", "Lager"]]} />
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
