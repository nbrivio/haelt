# ADR 0028: Start

Datum: 02.12.2026 · Status: angenommen

## Anlass

Nach dem Kundentest 1.2 ist «Offen» die Startseite (ADR 0025). Es fehlt ein Einstieg, der das Areal zeigt, das Wetter einordnet und in die eigene Arbeit führt, ohne den Hauswart durch Schritte zu führen. Dazu zwei Fragen: Was zeigt die Bühne, wenn Gebäude weit auseinander liegen? Und was gehört auf die Schulanlage Roggwil, wie sie wirklich ist?

## Entscheid

**Start (`/`)**, «Offen» wandert nach `/offen` und bleibt die ganze Liste.

1. **Bühne:** das Areal als Punktbild in 3D. Ziehen dreht und kippt, Rad und zwei Finger zoomen, ein Tipp auf ein Gebäude (oder seinen Code) fährt hin und zeigt darunter, was dort offen ist, mit «In Offen» (`/offen?ort=`) und «Im Areal». Doppeltipp setzt zurück. Codes sind echte Knöpfe (Tastatur, Vorlesen), Zähler wie auf «Offen».
2. **Wetter in der Bühne:** Licht und Schatten nach dem echten Sonnenstand am Ort (Höhe und Richtung, Schatten pro Punkt gerechnet), Nacht mit hellen Fenstern, Bedeckung dämpft die Sonne, Regen fällt als Linien, Schnee als Flocken, liegender Schnee hellt Dächer und Boden auf, Nebel verblasst nach hinten, Gewitter blitzt selten. Nur Grünfamilie. «Bewegung reduzieren»: stehendes Bild, kein Kreisen, keine fallenden Teilchen.
3. **Für dich offen:** Sofort, neu, überfällig, heute; was mir gehört, was niemandem gehört, bei der Leitung neue Meldungen. Höchstens sechs, «Erledigt» in einem Tipp wie auf «Offen».
4. **Wetter:** die nächsten zwölf Stunden (Temperatur, Niederschlag als Punktsäule, Wahrscheinlichkeit) und sechs Tage (Spanne über die Woche, Nulllinie, Schnee in cm). Hinweise wie bisher aus `weatherAlerts`. Quelle Open-Meteo mit Lage des Areals.
5. **Absprünge:** Ziele in a—real nach Wahl jeder Person, Links fürs ganze Team (beim Areal, gepflegt von der Leitung unter «Areal verwalten») und eigene Links (pro Person, auf dem Gerät). Nur `https`, Domain sichtbar, öffnet in neuem Fenster.

**Weit auseinander (Planbruch):** Orte werden nach Abstand gruppiert (unter 15 m eine Gruppe). Liegt eine Gruppe mehr als 25 m von der nächsten entfernt, rückt sie auf 12 m heran; in der Lücke steht ein Planbruch wie im Architekturplan, mit der echten Distanz. Innerhalb einer Gruppe bleibt der Massstab echt. Nachbarbauten und Strassen sind Kulisse und zählen nicht zur Distanz. Gilt für die Demo und für eingerichtete Areale (nach Koordinaten, Nord oben).

**Roggwil nach Luftbild:** Altes Schulhaus, Neues Schulhaus als zwei Kuben mit Zwischentrakt, Kindergarten über der St. Gallerstrasse, Sporthalle über dem Salbach (Planbruch 39 m), neu Pausenplatz, Allwetterplatz (Basketball), Spielplatz mit Sandkasten, Innenhof, Parkplätze. Bestätigt (02.12.2026): Sporthalle und Kindergarten gehören zum Areal und in die Verantwortung der Hauswartung; der lange Bau im Norden gehört nicht dazu und bleibt Kulisse (Nachbarbau, ohne Code). Adresse St. Gallerstrasse 58, 9325 Roggwil TG. Planachsen entlang der Strasse, Nord 46° rechts von Plan-oben.

**Adresse:** hinterlegt die Leitung unter «Areal verwalten»; die Hauswartung sieht dort, wer es tut.

## Daten

- Migration `20261202230000_absprunge.sql`: `locations.links jsonb` (nur Areal, höchstens 12, nur `https`).
- `location.update` nimmt `links` an (Leitung, nur Areal).
- Wetter: zusätzlich stündlich, Sonnenauf- und -untergang, Schneehöhe, Bedeckung.

## Nicht

Echte Grundrisse aus swissBUILDINGS3D (bleibt ADR 0007), Absprünge mit Anmeldung in fremde Werkzeuge, persönliche Links über Geräte hinweg.
