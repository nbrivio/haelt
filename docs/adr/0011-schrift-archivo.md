# 0011 · Schrift: Archivo statt GT America

Datum: 25.11.2026 · Status: angenommen

## Kontext

Das Brand Kit sieht GT America (Grilli Type, lizenzpflichtig) vor. Zum Start wird keine Lizenz gekauft. Bisher lief Inter als Zwischenlösung.

## Entscheid

**Archivo** (Omnibus-Type, SIL Open Font License 1.1) für Oberfläche und Überschriften, **IBM Plex Mono** (OFL) für Codes, IDs und Raumnummern. Beide über Fontsource als npm-Pakete, ohne externe Abrufe.

Verglichen in der App: Inter, Archivo, Instrument Sans, Geist. Archivo gewinnt, weil

- es wie GT America eine amerikanische Grotesk ist und Breite als Achse hat (schmalere Schnitte für Display in derselben Familie),
- es etwas schmaler läuft: lange Bezeichnungen wie «Spielplatz-Sichtkontrolle» passen auf kleinen Bildschirmen in eine Zeile,
- die Lizenz kommerzielle Nutzung, Einbettung und Auslieferung in der App ohne Kosten erlaubt.

Die Wortmarke bleibt unverändert (Pfade, keine Schrift).

## Folgen

- Brand Kit: Abschnitt Typografie um «Produktionsschrift Archivo» ergänzen; GT America bleibt Option für später.
- Schmale Breite (`font-stretch`) für grosse Titel kann später gezielt eingesetzt werden.
