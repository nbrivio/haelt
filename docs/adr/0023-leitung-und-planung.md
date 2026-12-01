# ADR 0023: Leitung und Planung: Lager, Auswertung, Rapport, Übergabe

Datum: 02.12.2026 · Status: angenommen · setzt Konzept «Kern, Lager, Auswertung» (26.11.) Punkte 2a, 3 und 4 um

## Entscheid

- **Verbrauchsmaterial** (`/lager`): Bestand, Einheit, Mindestbestand, Lagerort (bestehender Raum). Entnehmen und Ergänzen sind Differenzen (zwei Geräte offline ergeben zusammen den richtigen Bestand); «Gezählt» setzt den Stand mit Versionsprüfung. Negativer Bestand wird nicht verhindert, sondern als «Bestand zählen» angezeigt. Unter dem Minimum eine Zeile «Nachbestellen» in «Heute».
- **Auswertung** (`/auswertung`, nur Leitung): ein Monat, vier Zahlen (erledigt mit Durchschnittsdauer, offen am Monatsende mit überfällig, Kontrollen mit Mängeln, Meldungen mit Gefahr und von aussen), Meldungen nach Gebäude, Kontrollen, Zählerstände mit Verbrauch, Winterdienst, Ersatz nötig, Material. Jede Zahl führt zur Liste. Eine reine Funktion `monthReport` rechnet für Auswertung und Rapport. **Keine Zahlen pro Person.**
- **Monatsrapport** (`/auswertung/rapport`): dieselbe Rechnung als A4-Dokument; PDF über den Druckdialog des Geräts.
- **Abwesenheit mit Übergabe** (Team, Leitung): Person, Vertretung, bis wann. Offene Aufträge gehen beim Erfassen an die Vertretung, der Verlauf hält «Vertretung für …» fest. In «Heute» steht, wer wen vertritt.

## Grenzen

Zeiten im Winterdienst-Nachweis stammen vom Gerät (Handlung vor Ort, auch offline); der Eingang beim Server steht im Postausgang (`sync_operations.received_at`).
