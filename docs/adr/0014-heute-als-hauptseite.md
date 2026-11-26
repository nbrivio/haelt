# 0014 · Heute als Hauptseite, Areal als Ort, visuelles System 1.2

Datum: 26.11.2026 · Status: angenommen (Product Owner, 26.11.2026) · ersetzt ADR 0006

## Kontext

UX/UI-Review vom 26.11.2026 (Projektdokument `ux-review-sprint-2026-11-26`): Die Startseite zeigte das Areal, der Hauswart fragt aber «Was mache ich jetzt, und wo?». Hauswarte haben bestätigt, dass 3D unterwegs Kulisse ist. Gemessen im Produktions-Build (Software-Grafik, Obergrenze): Nach dem Desktop-Start war die Bedienung in den folgenden 5 s während 4,8 s blockiert, weil die 3D-Szene jedes Bild neu zeichnete.

## Entscheid

**«Rundgang auf der Werkbank»: Tagesbegleiter als Reihenfolge, Arbeitsliste als Fläche, Lageplan im Dienst der Arbeit.**

- **Heute (`/`) ist die Hauptseite auf allen Grössen.** Der Tag als Rundgang: Aufträge (meine und ohne Zuständigkeit, für die Leitung auch Prüfungen), fällige Kontrollen und für die Leitung neue Meldungen in einem Zeilenformat, gruppiert nach Gebäude. Gebäude mit dem Dringendsten zuerst (`buildTour`, reine Funktion). Der erste Eintrag ist «Jetzt». Die Reihenfolge ist ein Vorschlag, jeder Eintrag ist wählbar. «Im Team» eingeklappt.
- **Ab 768 px zwei Spalten:** links der Rundgang, rechts der gewählte Eintrag (`/?w=`) mit Lageplan, Ort samt Rufnamen und Hauptaktion. Auftrag starten und abschliessen, Meldung sichten ohne Seitenwechsel. **Handy:** «Jetzt» als einziger dunkler Block mit Aktion, darunter «Danach, nach Gebäude».
- **Kein Gruss, keine Wetteranzeige.** Kopf: Datum, «Heute», Zahlen als Verweise. Höchstens ein Hinweisstreifen (Wetter), weitere im Aufklappen.
- **Dock:** Heute · Aufträge · Scannen · Areal · Melden. Suchen im Kopf (Feld ab 768 px, Lupe auf dem Handy), ⌘K und «/» bleiben.
- **Areal (`/areal`) ist ein Ort:** Lageplan als Standard (flaches SVG, sofort da, mit Tastatur bedienbar; ohne Grundformen aus den Koordinaten), darunter Gebäude und Räume. «3D» (Demo) bzw. «Karte» (eingerichtete Areale) ist eine gewählte Ansicht, lädt erst dann. `/areal?ort=` markiert Gebäude und Raum.
- **3D entschlackt:** Zeichnen nur bei Bedarf (läuft nach Laden, Auswahl und Bedienung 2,6 s weiter, dann Ruhe), keine Schatten, keine Bäume, Bänke, Niederschlag, Kamerafahrt, Wetter- und Jahreszeit-Vorschau; Pixeldichte höchstens 1,5. Die Szene folgt der Darstellung (hell/dunkel) statt der Tageszeit.

### Visuelles System 1.2

- Zeilen mit Haarlinien statt Karten; Karten nur für «Jetzt», Hinweise und Behälter. Radien 6 / 8 / 12 (vorher 6 / 12 / 20), Pille nur für Aktionen und Zustände.
- Eine Bedeutung pro Farbe: Graphit = Text und Hauptaktion, Lime = gewählt und «Jetzt», Gelb = nur Warnhinweis, Rot = Gefahr und überfällig (immer mit Wort), Blau = Fokus. Zähler und «Demo» neutral.
- Seitentitel 26, Abschnitt 18, Text 15/16, Zusatz 13; keine Versalien-Labels, kein Zierstrich über Titeln.
- Die Ortsnummer in Mono steht als erster Baustein jeder Zeile (Heute, Aufträge).

## Wirkung (gleiche Messung)

| | vorher | nachher |
|---|---|---|
| Desktop-Start, Arbeit sichtbar | 0,38 s | 0,24 s |
| Blockierte Zeit in den 5 s danach | 4,8 s | 0 s |
| Desktop-Start bei 4× gedrosselter CPU | 0,89 s, weiter blockiert | 0,66 s, 0 s blockiert |
| 3D beim Start geladen | ja | nein |

## Offen

- Entspricht die Reihenfolge nach Gebäude dem Gehweg? Vermisst die Leitung die Bühne? Mit Hauswarten prüfen.
- Nachtrag 26.11. morgens: zwei Schriftstärken (500, 700), Zeilenformat mit Ortsnummer auch in Inventar und Kontrollen, Ladezustand im Zeilenformat. «Areal einrichten» ab Schritt 2 (Karte) noch nicht im neuen System geprüft.
- Daten einmal laden und teilen (mit dem Server).
- Brand Kit um «Produkt 1.2» nachführen.

## Nachtrag 26.11.2026: Farbe 1.3, nur Grün

Entscheid Product Owner: Gelb und Orange verlassen das Farbsystem; die Oberfläche bleibt bei einer Farbfamilie, Grün in hellen bis kräftigen Stufen. Das beruhigt.

- Hinweis (`--ar-signal`): kräftiges Grün #D7FF2E (Growth aus dem Brand Kit) statt Gelb #F6D544.
- Achtung (`--ar-warning`, z. B. «Hoch», «Befriedigend», «1 offen»): dunkles Grün #3F5A12 (hell) bzw. #C9E86E (dunkel) statt Orange; Tönung #EEF5D6 bzw. #27321A. Bedeutung trägt weiterhin Wort und Icon, nie die Farbe allein.
- Gewählt und «Jetzt» bleiben weiches Lime #E2F296. 3D: Fensterlicht und Herbstkronen ohne Gelb.
- **Rot bleibt** für Gefahr und überfällig, als einzige Farbe ausserhalb der Grünfamilie; auf dem dunklen «Jetzt»-Block helles Rot statt Gelb.
