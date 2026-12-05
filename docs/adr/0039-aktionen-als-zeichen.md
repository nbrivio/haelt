# ADR 0039: Aktionen im Seitenkopf als Zeichen

Datum: 05.12.2026 · Status: angenommen

## Anlass

Knöpfe wie «Firma erfassen», «Wiederkehrend» oder «Orte bearbeiten» nahmen im Seitenkopf viel Platz, am Handy oft eine eigene Zeile. a—real ist ein Werkzeug für Leute, die es täglich brauchen; sie kennen die Zeichen nach dem ersten Tag.

## Entscheid

1. **Aktionen im Seitenkopf sind runde Zeichen** (48 × 48), ohne Text: Baustein `Action` in `components/action.tsx`.
2. **«+» heisst überall «erfassen»**, immer für das, was die Seite zeigt. Stift = bearbeiten, Kreispfeile = Wiederkehrend, Pfeil in die Ablage = als Dokument.
3. **Name bleibt:** jede Aktion hat einen Namen für Bildschirmleser; am Desktop erscheint er beim Überfahren (nach 0,3 s) und mit der Tastatur. Am Handy gibt es kein Überfahren, dort trägt das Zeichen allein.
4. **Text bleibt, wo jemand zum ersten Mal steht:** leere Seiten («Erste Firma erfassen»), «Areal einrichten», Formulare, Bestätigungen und alles, was eine Zahl nennt («3 Etiketten drucken»).

## Folgen

- Umgestellt: Offen (Auftrag, Wiederkehrend), Areal (Orte bearbeiten), Inventar, Lager, Anlässe, Firmen, Wiederkehrend (je erfassen), Bericht (Monatsrapport).
- Neue Seiten nehmen `Action` für die Aktion im Kopf.
