# ADR 0040: «Heute wichtig» auf Start und der Erfolg nach getaner Arbeit

Status: angenommen · 6. Dezember 2026

## Ausgangslage

Der Wetterhinweis stand als einzelne Zeile unter dem Areal und ging unter. Was heute sonst drängt (Gefahr, Überfälliges, Anlässe), stand an anderen Orten. Nach dem Abschluss einer Checkliste erschien die Bestätigung ohne eigenen Moment.

## Entscheid

1. Start bekommt direkt unter dem Titel die Box «Heute wichtig». Die Reihenfolge ist fest: offene Gefahr, Wetter von heute früh oder mit Gefahrenstufe, Überfälliges, Anlässe von heute, neue Meldungen (Leitung), übriges Wetter, Nachbestellen. Drei Hinweise stehen da, der Rest klappt auf. Ist nichts dabei, steht eine ruhige Zeile.
2. Jeder Hinweis führt zur Arbeit. Wetter bringt sie mit: Winterdienst starten, zum bestehenden Auftrag oder einen Auftrag anlegen.
3. Rot bleibt der Gefahr vorbehalten. Gefährliches Wetter bekommt nur einen betonten Rand.
4. Die Rangfolge ist eine reine Funktion (`lib/insights.ts`) mit Tests. Der alte Wetterhinweis entfällt.
5. Erfolg nach «Abschliessen»: die Fläche kommt, der Haken zeichnet sich, ein Ring läuft einmal nach aussen, dann erscheinen Ort, Titel und Fakten der Reihe nach. Danach steht alles still. Auf dem Handy ein kurzer Vibrationsimpuls. Bei «Bewegung reduzieren» steht alles sofort.

## Folgen

Neue Arten von Hinweisen kommen als weiterer Fall in `buildInsights` dazu und brauchen einen Platz in der Rangfolge.
