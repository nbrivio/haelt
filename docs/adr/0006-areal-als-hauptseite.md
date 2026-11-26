# ADR 0006: Das Areal ist die Hauptseite, kein Menü

Datum: 25.11.2026 · Status: ersetzt durch ADR 0014 (26.11.2026)

## Entscheid
Die Startseite ist eine 3D-Bühne des Areals. Alle Informationen kommen dort zusammen; es gibt kein klassisches Menü und kein Dashboard aus Kacheln.

- **Bühne:** Eingerichtete Areale zeigen echte Gebäude in 3D (swisstopo-Vektorkarte, Höhen aus der Grundkarte, eigene Gebäude über die amtliche Koordinate der EGID). Die Demo zeigt ein schematisches, isometrisches Modell aus den Grundformen der Marke (SVG, ohne WebGL), klar als «keine echten Grundrisse» gekennzeichnet. Es hängen keine erfundenen Pendenzen an echten Gebäuden.
- **Markierungen** über jedem Gebäude und jeder Zone: Code, Stand als Zahl plus Icon (kritisch, überfällig, offen, erledigt). Antippen öffnet den **Inspector** mit offenen Aufträgen, Räumen, «Hier melden» und Inventar am Ort.
- **Heute:** ein Strom nach Dringlichkeit: Gefahr, Wetterhinweise, neue Meldungen, zur Prüfung, für dich, ohne Zuständigkeit, nie beurteiltes Inventar. Karten erscheinen nur, wenn es etwas zu tun gibt.
- **Wetter:** Open-Meteo (CC BY 4.0). Hinweise für Schnee, Schneefall, Frost/Glätte, Sturm, Starkregen, Gewitter, Hitze mit Vorschlag; die Leitung legt daraus mit einem Tipp einen Auftrag an. Schwellen sind Arbeitsannahmen.
- **Navigation:** ein Dock (Areal, Suchen, Meldungen, Scannen, Melden) und eine Befehlsleiste (⌘K, «/»), die Orte, Aufträge, Objekte und Aktionen findet. Alle anderen Seiten sind Ebenen über dem Areal mit Weg zurück.
- Eigene Wettersymbole im Stil der a—real-Icons, weil das Kit keine enthält.

## Grenzen
- Open-Meteo frei nur für nicht-kommerzielle Nutzung: vor dem Verkauf Abo oder MeteoSwiss-Daten über das Backend.
- Die echte 3D-Ansicht ist mit Testdaten gebaut; im Browser mit Live-Karte noch zu prüfen. Ohne WebGL oder Netz erscheint ein Hinweis, die Panels bleiben nutzbar.
- Schematische Modelle für Kunden ohne EGID-Daten bräuchten einen Editor; heute nur für die Demo.

## Nachtrag 25.11.2026, Version 0.9

Mit Hauswarten bestätigt: unterwegs zählt das Handy, und die 3D-Ansicht ist dort nur Kulisse. Unter 1024 px steht deshalb «Heute» zuerst. Das Areal ist eine Zeile «Areal in 3D», die das Modell im Vollbild öffnet; WebGL lädt erst dann. Ab 1024 px (Desktop, Tablet quer) bleibt das Areal die Bühne. Siehe Nachtrag ADR 0008.
