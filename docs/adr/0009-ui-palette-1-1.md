# 0009 · UI-Palette 1.1: ruhiger als die Kampagnenfarben

Datum: 25.11.2026 · Status: angenommen (Product Owner, 25.11.2026), Brand Kit noch nachzuführen

## Kontext

In der Anwendung wirkten Ground (#0B2D24) als grosse Fläche und Growth (#D7FF2E) als Neon zu hart. Referenz des Product Owners: neutrales Grau, fast schwarzes Graphit, weiches Lime, grosse Rundungen, Karten ohne harte Linien.

## Entscheid

Die Oberfläche nutzt eine eigene UI-Palette. Wortmarke, Signet, Etiketten und Kampagnen bleiben im Brand Kit 1.0.

| Rolle | Token | Wert | statt |
|---|---|---|---|
| Dunkle Flächen, Text, Hauptaktion | `--ar-ui-ink-strong` | #161B19 | Ground #0B2D24 |
| Akzent (aktiv, Badges, Hauptaktion auf Dunkel) | `--ar-ui-accent` | #E2F296 | Growth #D7FF2E |
| Heller Text auf Dunkel, Chips | `--ar-ui-light` | #F5F6F3 | Concrete #F3F1E8 |
| Hintergrund | `--ar-ui-canvas` | #F3F0E8 (helles Beige, Nachtrag 25.11. abends) | Concrete |
| Auswahl | `--ar-ui-selected` | #F1F6DC | GrowthTint |
| Linien | `--ar-ui-border` | #E4DFD4 | #CDD5CE |
| Sekundärtext | `--ar-ui-text-muted` | #5E5B53 | #50645A |

Radien 6/12/20 px, Buttons und Tabs als Pillen. Signal, Danger, Warning, Success unverändert. 3D-Bühne: Studienmodell bei Tag, Graphit bei Nacht.

Tailwind-Namen (`ground`, `growth`, `concrete`) bleiben, damit der Code stabil ist; ihre Werte kommen aus der UI-Palette.

## Folgen

- Brand Kit auf 1.1 nachführen (Abschnitt «Produkt»), sonst gilt dieses ADR als Ausnahme.
- Kontraste der neuen Kombinationen sind berechnet, die vollständige Prüfung aller Zustände steht aus.

## Nachtrag 25.11.2026, Version 0.9: Darstellung «Dunkel»

Weil der Arbeitstag vor 7 Uhr beginnt, gibt es eine dunkle Darstellung, wählbar pro Gerät unter «Team und Gerät» (Hell, Dunkel, Wie das Gerät). **Standard bleibt Hell**; die dunkle Variante ist ein Vorschlag zur Freigabe durch den Product Owner.

| Rolle | Token | Dunkel |
|---|---|---|
| Grund | `--ar-ui-canvas` | #0F1312 |
| Karten | `--ar-ui-surface` | #181D1B |
| Dunkle Flächen (Dock, Kacheln) | `--ar-ui-ink-strong` | #2B3330 |
| Hauptaktion, Auswahl | `--ar-ui-primary` | #E2F296 (Lime), Text #161B19 |
| Text / Sekundärtext | `--ar-ui-text` / `--ar-ui-text-muted` | #F2F1EC / #AEABA2 |
| Linien / Eingabegrenzen | `--ar-ui-border` / `--ar-ui-control` | #2E3532 / #7C7970 |
| Status | success, warning, danger, info | #7FD1A0, #F0B350, #FF8F86, #8EC3EC |

Kontraste berechnet: Text 15:1, Sekundärtext 7,4:1, Eingabegrenzen 3,9:1, Statusfarben über 7:1 auf Karten. Die Wahl wird vor dem ersten Zeichnen gesetzt (kein Aufblitzen). Ausgewählte Chips nutzen neu `primary` statt `ground`: hell unverändert, dunkel Lime. Die 3D-Bühne folgt weiter der Tageszeit, nicht der Darstellung.
