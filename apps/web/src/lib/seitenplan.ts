/**
 * Seitenplan (ADR 0037): jede Seite hat genau ein Zuhause, an dem man sie ohne Suche und ohne Schnellzugriff findet.
 * Wer eine Seite baut, trägt sie hier ein; der Test `seitenplan.test.ts` schlägt fehl, wenn eine Seite fehlt
 * oder an ihrem Zuhause kein Link auf sie steht. Suche (⌘K) und Schnellzugriff sind Abkürzungen, kein Zuhause.
 */
export type Zuhause =
  /** Hauptleiste oben bzw. unten am Handy. */
  | { art: "leiste" }
  /** Umschalter eines Bereichs (Areal, Bericht). */
  | { art: "umschalter"; bereich: "Areal" | "Bericht" }
  /** Menü hinter dem Kürzel der Person. */
  | { art: "menue" }
  /** Sichtbarer Link oder Knopf auf einer anderen Seite; `datei` ist die Quelle, in der er steht. */
  | { art: "von"; seite: string; datei: string }
  /** Kommt von aussen: QR-Code, Anmeldung, alter Link. Braucht keinen Link in der App. */
  | { art: "aussen"; grund: string };

const von = (seite: string, datei: string): Zuhause => ({ art: "von", seite, datei });

export const SEITENPLAN: Record<string, { titel: string; zuhause: Zuhause }> = {
  "/": { titel: "Start", zuhause: { art: "leiste" } },
  "/offen": { titel: "Aufgaben", zuhause: { art: "leiste" } },
  "/areal": { titel: "Areal · Orte", zuhause: { art: "leiste" } },
  "/scan": { titel: "Scannen", zuhause: { art: "leiste" } },
  "/auswertung": { titel: "Bericht · Monat", zuhause: { art: "leiste" } },
  "/meldungen/neu": { titel: "Melden", zuhause: { art: "leiste" } },

  "/anlaesse": { titel: "Areal · Anlässe", zuhause: { art: "umschalter", bereich: "Areal" } },
  "/inventar": { titel: "Areal · Inventar", zuhause: { art: "umschalter", bereich: "Areal" } },
  "/lager": { titel: "Areal · Lager", zuhause: { art: "umschalter", bereich: "Areal" } },
  "/firmen": { titel: "Areal · Firmen", zuhause: { art: "umschalter", bereich: "Areal" } },
  "/auswertung/winterdienst": { titel: "Bericht · Winterdienst", zuhause: { art: "umschalter", bereich: "Bericht" } },
  "/export": { titel: "Bericht · Export", zuhause: { art: "umschalter", bereich: "Bericht" } },

  "/einstellungen": { titel: "Einstellungen", zuhause: { art: "menue" } },
  "/team": { titel: "Team und Abwesenheiten", zuhause: von("/einstellungen", "app/(app)/einstellungen/page.tsx") },
  "/areal/verwalten": { titel: "Areal verwalten", zuhause: von("/areal", "app/(app)/areal/page.tsx") },
  "/areal/qr": { titel: "Meldungen von aussen (QR)", zuhause: von("/einstellungen", "app/(app)/einstellungen/page.tsx") },
  "/areal/einrichten": { titel: "Areal einrichten", zuhause: von("/areal", "app/(app)/areal/page.tsx") },

  "/wiederkehrend": { titel: "Wiederkehrend", zuhause: von("/offen", "app/(app)/offen/page.tsx") },
  "/wiederkehrend/neu": { titel: "Wiederkehrende Arbeit erfassen", zuhause: von("/wiederkehrend", "app/(app)/wiederkehrend/page.tsx") },
  "/wiederkehrend/detail": { titel: "Wiederkehrende Arbeit", zuhause: von("/wiederkehrend", "components/controls.tsx") },
  "/kontrollen/durchfuehren": { titel: "Checkliste durchführen", zuhause: von("/wiederkehrend/detail", "app/(app)/wiederkehrend/detail/page.tsx") },
  "/auftraege/neu": { titel: "Auftrag erfassen", zuhause: von("/offen", "app/(app)/offen/page.tsx") },
  "/auftraege/detail": { titel: "Auftrag", zuhause: von("/offen", "app/(app)/offen/page.tsx") },
  "/meldungen/detail": { titel: "Meldung", zuhause: von("/offen", "lib/open.ts") },
  "/inventar/neu": { titel: "Objekt erfassen", zuhause: von("/inventar", "app/(app)/inventar/page.tsx") },
  "/inventar/objekt": { titel: "Objekt", zuhause: von("/inventar", "app/(app)/inventar/page.tsx") },
  "/scan/ort": { titel: "Ort nach dem Scannen (Reinigungsnachweis)", zuhause: von("/scan", "app/(app)/scan/page.tsx") },
  "/auswertung/rapport": { titel: "Monatsrapport", zuhause: von("/auswertung", "app/(app)/auswertung/page.tsx") },
  "/export/druck": { titel: "Export drucken", zuhause: von("/export", "app/(app)/export/page.tsx") },

  "/login": { titel: "Anmelden", zuhause: { art: "aussen", grund: "Einstieg ohne Anmeldung" } },
  "/melden": { titel: "Meldung von aussen", zuhause: { art: "aussen", grund: "QR-Code an der Tür" } },
  "/melden/stand": { titel: "Stand einer Meldung", zuhause: von("/melden", "app/melden/page.tsx") },
  "/auftraege": { titel: "Umleitung nach Aufgaben", zuhause: { art: "aussen", grund: "alter Link (ADR 0029)" } },
  "/meldungen": { titel: "Umleitung nach Aufgaben", zuhause: { art: "aussen", grund: "alter Link (ADR 0029)" } },
  "/kontrollen": { titel: "Umleitung nach Wiederkehrend", zuhause: { art: "aussen", grund: "alter Link (ADR 0026)" } },
  "/kontrollen/neu": { titel: "Umleitung nach Wiederkehrend", zuhause: { art: "aussen", grund: "alter Link (ADR 0026)" } },
};
