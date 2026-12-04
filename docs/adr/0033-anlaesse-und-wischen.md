# ADR 0033: Anlässe und Löschen per Wischen

Datum: 04.12.2026 · Status: angenommen

## Anlässe (leicht)

- Neuer Bereich unter Areal: **Orte · Anlässe · Inventar · Lager**. Ein Anlass hat Titel, Art (Vermietung, Schule, Anderes), Ort, Beginn und Ende, Veranstalter und Notiz.
- Erfassen und ändern im Blatt; Leitung und Hauswartung dürfen das. Über Mitternacht: «Bis» vor «Von» heisst nächster Tag.
- Auf **Start** stehen die Anlässe der nächsten sieben Tage (höchstens vier), ein laufender Anlass pulsiert grün.
- Gelöscht wird weich (`cancelled_at`), der Prüfpfad bleibt vollständig. Keine Telefonnummern im Veranstalter: den Plan sehen alle.
- Später: Vorbereitung und Kontrolle danach als Arbeit in «Offen», Wiederholung (Training jeden Dienstag), Stunden pro Mieter im Bericht, Kalender-Abo aus dem Buchungssystem der Gemeinde.

## Löschen per Wischen

- Nach links wischen öffnet die rote Taste «Löschen», weit wischen löscht sofort (mit leichter Vibration, wo das Gerät es kann). Senkrechtes Scrollen bleibt frei. Tastatur: Entf öffnet die Taste.
- Gelöschtes verschwindet sofort; der Befehl geht erst nach fünf Sekunden raus, bis dahin **Rückgängig**.
- Was «Löschen» bedeutet: Auftrag → abgebrochen («Gelöscht»), Meldung → verworfen, Anlass → gelöscht. Alles bleibt im Verlauf und im Prüfpfad.
- Wer darf: Leitung alles; Hauswartung offene und eigene Aufträge sowie Anlässe; Meldungen nur die Leitung. Wiederkehrende Arbeit wird nicht weggewischt (sie ist ein Plan); beenden im Detail.
- Dafür darf die Hauswartung neu offene und eigene Aufträge abbrechen (vorher nur die Leitung).
