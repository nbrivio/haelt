# ADR 0036: Formularfelder auf React Aria Components

Datum: 05.12.2026 · Status: angenommen

## Anlass

Datum, Zeit und Auswahl liefen über die Felder des Browsers. Der Kalender und die Listen sahen je nach Gerät anders aus, in Blau und Systemschrift, und passten nicht zum Rest. Rückmeldung: hier ist das Maximum nicht herausgeholt; bewährte Bausteine verwenden statt selbst erfinden.

## Entscheid

1. **Basis: React Aria Components (Adobe)**, dazu `@internationalized/date`. Tastatur, Bildschirmleser, Berührung, Sprache (de-CH, Woche ab Montag) und das Platzieren der Aufklappfelder kommen von dort. Form, Farbe und Bewegung sind unsere. Keine fertig gestaltete Bibliothek, damit nichts fremd aussieht.
2. **Vier Felder in `components/fields.tsx`:**
   - `DateBox`: Tag, Monat und Jahr tippen oder im Kalender wählen. Heute trägt einen Punkt, Wochenenden sind zurückgenommen, unten «Heute», «Morgen», «In einer Woche». Beim Blättern kommt das Monatsblatt aus der Richtung, in die geblättert wird.
   - `TimeBox`: Stunde und Minute tippen oder aus der Liste wählen; die Liste geht bei der aktuellen Zeit auf.
   - `SelectBox`: Liste mit Code in Mono und Haken beim gewählten Eintrag; tippen springt zum Eintrag.
   - `CheckBox`: Häkchen mit gezeichnetem Haken.
3. **Werte bleiben Text** («2026-12-06», «21:00», ID), wie bei den Feldern des Browsers. Darum ändert sich an Speichern und Prüfen nichts.
4. **Fokus einheitlich:** Rahmen in der Hauptfarbe mit weichem Ring, auch bei den Textfeldern (`inputCls`).
5. **Aufklappen:** vom Feld aus, 170 ms, auf demselben Weg zurück (ADR 0032). Esc schliesst nur das Aufklappfeld, nicht das Blatt darunter.

## Folgen

- Neue Abhängigkeiten `react-aria-components` und `@internationalized/date`; nach dem Übernehmen einmal `npm install`.
- Ersetzt in: Anlass, Wiederkehrend (Formular und Aussetzen), Auftrag «Datum und Zeit», Export, Vertretung im Team, Ort verschieben.
- Noch Browser-Feld: die Gebäudeliste beim Einrichten des Areals (Häkchen in einer ganzen Zeile).
