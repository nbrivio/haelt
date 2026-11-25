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
