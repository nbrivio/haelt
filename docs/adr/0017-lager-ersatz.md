# ADR 0017: Lager, Teil 1: «Ersatz nötig» für Geräte

Datum: 27.11.2026 · Status: angenommen · setzt Konzept «Kern, Lager, Auswertung» (26.11.2026), Punkt 2b um

## Anlass

Die Leitung will wissen, wann ein Gerät (Leiter, Schere, Rasenmäher) ersetzt werden muss. Ein zweites Verzeichnis neben dem Inventar kommt nicht in Frage.

## Entscheid

- Das Objekt im Inventar bekommt zwei freiwillige Zahlen: `acquiredYear` (Anschaffungsjahr) und `lifespanYears` (Nutzungsdauer in Jahren). Ältere Objekte bleiben ohne Angabe gültig.
- «Ersatz» wird nicht gespeichert, sondern berechnet (`replacement` in `packages/domain`):
  - **nötig:** Zustand mangelhaft oder unsicher, oder Anschaffung + Nutzungsdauer ≤ laufendes Jahr.
  - **bald:** Nutzungsdauer endet im nächsten Jahr («Ersatz 2027»), oder Zustand befriedigend nach halber Nutzungsdauer («Ersatz bald»).
  - Ohne beide Zahlen zählt nur der Zustand.
- Inventar: die Ansicht «Ersatz» ersetzt «Handlungsbedarf» (alte Adresse `zustand=handlung` führt dorthin). Nötig steht vor bald. In der Zeile steht das Wort, keine Farbe.
- Objekt: Anschaffung und Nutzungsdauer bei den Fakten, ändern über zwei Zahlenfelder. Jede Änderung steht in der Historie und im Postausgang (`asset:life`).
- Erfassen: dieselben zwei Felder, freiwillig.

## Bewusst nicht dabei

Preise, Budget, Lieferanten, Bestellungen, Ausleihe. Kein Eintrag in «Heute»: Ersatz ist Planung, keine Tagesarbeit. «Unsicher» wird wie bisher über die Meldung sofort zum Auftrag.

## Folgen

- Teil 2 (Verbrauchsmaterial mit Bestand, Mindestbestand, Entnahme, «Nachbestellen» in Heute) ist ein eigener Schritt mit eigenem Datentyp.
- Die Auswertung für die Leitung übernimmt die Zahl «Ersatz nötig» aus derselben Funktion.
- Supabase: zwei nullable Spalten an `assets`; die Regel bleibt im Client und im Rapport dieselbe Funktion.
