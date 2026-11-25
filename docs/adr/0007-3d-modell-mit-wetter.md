# ADR 0007: 3D-Architekturmodell mit Live-Wetter

Datum: 25.11.2026 · Status: angenommen

## Entscheid
Die Demo-Anlage wird als 3D-Architekturmodell gezeigt (Three.js über React Three Fiber, nur auf der Hauptseite und erst bei Bedarf geladen):
Baukörper mit Fenstern je Geschoss, Holzfassade, Satteldach, Brüstungen, Bäume nach Jahreszeit (immergrün und Laub), Wege, Rasen, Sportplatz, Bänke. Schatten von einer Sonne, deren Licht der Tageszeit folgt.

- **Live-Stimmung** (`lib/mood.ts`): Jahreszeit aus dem Datum, Himmel und Tag/Nacht aus Open-Meteo. Nachts wird der Hintergrund Ground und die Fenster leuchten in Signal. Schnee deckt Dächer und Boden; Regen und Schnee fallen sichtbar, Menge aus der Prognose; Nebel als Dunst.
- **Vorschau:** Jahreszeit, Wetter und Tag/Nacht lassen sich ansehen; «Zurück zu live» stellt die Wirklichkeit wieder her.
- **Kamera:** Einflug beim ersten Öffnen, Kamerafahrt (langsame Drehung, gespeichert), weiches Zentrieren auf die Auswahl, Drehen, Zoomen und Zurücksetzen per Knopf. Das Modell steht in der freien Fläche zwischen den Panels.
- **Panels:** «Heute» und der Inspector lassen sich ein- und ausklappen; Gruppen in «Heute» einzeln. Der Zustand bleibt lokal gespeichert.
- Ohne WebGL greift das isometrische SVG-Modell, bei reduzierter Bewegung entfallen Einflug, Kamerafahrt und fallender Niederschlag.

## Grenzen
- Das Modell ist schematisch und frei komponiert, keine amtliche Gebäudegeometrie. Echte Areale nutzen weiterhin die swisstopo-Ansicht.
- Detailgrad (Türen, Dachaufbauten, Material-Texturen) und Leistung auf älteren iPads sind noch zu prüfen.
