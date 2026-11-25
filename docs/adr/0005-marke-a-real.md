# ADR 0005: Neue Marke a—real und Umbau der Oberfläche

Datum: 25.11.2026 · Status: angenommen

## Entscheid
Das Produkt heisst **a—real** (technisch `a-real`) und ersetzt hält. Grundlage ist das Brand Kit v1.0.0 unter `_Design/a-real-brand-kit`. Die Oberfläche ist vollständig darauf umgebaut:

- Tokens aus `tokens/brand.css`, Light Theme. Ground für Text und primäre Aktionen, Concrete als Canvas, Weiss für Karten, GrowthTint für Auswahl, Growth für den aktiven Zustand, Signal nur für die Demo-Markierung.
- Logos, App-Icons, Icon-Sprite und Formen unverändert aus dem Kit unter `public/brand/`. Keine Ersatzlogos, keine zweite Iconbibliothek (Lucide entfernt).
- Schrift: Inter (variabel mit optischer Grösse statt Inter Display) und IBM Plex Mono, selbst gehostet über Fontsource, bis GT America lizenziert ist.
- Informationsarchitektur nach Kit: Übersicht, Areal, Aufträge, Meldungen, Mehr. Meldungen und ihre Triage haben einen eigenen Bereich und wiederholen sich nicht mehr auf der Startseite. Inventar, Scannen und Team liegen auf dem Desktop in der Seitenleiste, mobil unter «Mehr».
- Routen: `/areal`, `/areal/einrichten`, `/auftraege`, `/meldungen`, `/meldungen/neu`, `/mehr`. `/scan?c=…` bleibt, damit gedruckte Etiketten funktionieren.
- Inventar-IDs neu `INV-0001`. Paket-Scope `@a-real/*`. Lokale Datenbank `a-real:*` (die Demo startet neu).

## Begründung
Das Kit ist die Single Source of Truth. Eine Mischung aus alter und neuer Marke würde beide schwächen. Funktionen und Regeln bleiben, wie sie sind; geändert wurden Gestalt, Sprache und Navigation.

## Offen
- GT-America-Lizenz, Marken- und Domainprüfung für a—real.
- Kontrast aller Zustände im echten Gerät prüfen (berechnet sind nur die Kernkombinationen).
- Dark Theme erst nach Tests freigeben.
