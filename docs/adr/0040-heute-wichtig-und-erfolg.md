# ADR 0040: «Heute wichtig» auf Start und der Erfolg nach getaner Arbeit

Status: angenommen · 6. Dezember 2026

## Ausgangslage

Der Wetterhinweis stand als einzelne Zeile unter dem Areal und ging unter. Was heute sonst drängt (Gefahr, Überfälliges, Anlässe), stand an anderen Orten. Nach dem Abschluss einer Checkliste erschien die Bestätigung ohne eigenen Moment.

## Entscheid

1. Start bekommt direkt unter dem Titel die Box «Heute wichtig». Die Reihenfolge ist fest: offene Gefahr, Wetter von heute früh oder mit Gefahrenstufe, Überfälliges, Anlässe von heute, neue Meldungen (Leitung), übriges Wetter, Nachbestellen. Ist nichts dabei, steht eine ruhige Zeile.
2. Jeder Hinweis führt zur Arbeit. Wetter bringt sie mit: Winterdienst starten, zum bestehenden Auftrag oder einen Auftrag anlegen.
3. Rot bleibt der Gefahr vorbehalten. Gefährliches Wetter bekommt nur einen betonten Rand.
4. Die Rangfolge ist eine reine Funktion (`lib/insights.ts`) mit Tests. Der alte Wetterhinweis entfällt.
5. Erfolg nach «Abschliessen»: die Fläche kommt, der Haken zeichnet sich, ein Ring läuft einmal nach aussen, dann erscheinen Ort, Titel und Fakten der Reihe nach. Danach steht alles still. Auf dem Handy ein kurzer Vibrationsimpuls. Bei «Bewegung reduzieren» steht alles sofort.

## Nachtrag 1.17: eine Tafel, links neben dem Areal

Statt mehrerer Kacheln gibt es eine einzige Tafel mit allen Hinweisen, eine Zeile pro Hinweis. Ab Desktop steht sie links neben dem Areal auf derselben Fläche, das Areal füllt den Rest. Am Handy steht sie unter dem Titel mit drei Zeilen und «weitere».

## Nachtrag 1.17.1: Erfolg auch am Auftrag und bei «Gereinigt»

Dasselbe Zeichen erscheint nach dem eigenen Abschluss eines Auftrags (über dem nächsten Schritt, nur direkt danach, nicht beim späteren Öffnen) und im Knopf «Gereinigt». Auf hellem Grund in Tiefgrün statt Lime. Dazu ein Telefon-Zeichen im Satz für «Anrufen».

## Nachtrag 1.19: Erfolg ab Tablet

Ab Tablet verlässt ein abgeschlossener Auftrag die Liste, und mit ihm verschwand das Detail rechts samt Erfolg. Jetzt bleibt rechts eine dunkle Fläche mit demselben Zeichen, «Erledigt» oder «Erledigt, zur Abnahme», und «Weiter» zur nächsten Zeile, bis eine andere Zeile gewählt wird. «Erledigt in einem Tipp» zeigt das Zeichen in der Meldung unten, wiederkehrende Arbeit ohne Checkliste über dem Formular.

## Folgen

Neue Arten von Hinweisen kommen als weiterer Fall in `buildInsights` dazu und brauchen einen Platz in der Rangfolge.
