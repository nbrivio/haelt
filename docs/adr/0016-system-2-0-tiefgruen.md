# ADR 0016: System 2.0 «Tiefgrün»

Datum: 26.11.2026 · Status: angenommen · ersetzt das visuelle System 1.2/1.3 (ADR 0009, 0011, Teile von 0014)

## Anlass

Rückmeldungen von Kunden zum Erscheinungsbild waren nicht gut. Graphit, Beige, Haarlinien und kleine Pillen wirkten wie ein Ticket-Werkzeug; alles Überfällige stand rot und damit gleich laut.

## Entscheid

- **Fläche:** Tiefgrün (#0A2724) für Kopf, «Jetzt» und «Wer arbeitet?». Listen und Formulare auf Papier (#F3F6EE).
- **Farbe:** Lime (#CFF25A) für die eine Aktion, Mint für Hinweise und offene Arbeit, Salbei als Nebenfläche. Überfällig ist ein Datum mit Fliederpunkt (#B98AC4). Rot nur bei Gefahr.
- **Schrift:** Red Hat Display (Titel 400, Ort kursiv 300), Red Hat Text, Red Hat Mono für Ortsnummern. Alle OFL. Archivo und IBM Plex Mono entfallen.
- **Form:** Ecken 4 px, Aktionen als Pille, keine Schatten.
- **Heute:** links die Fläche mit dem gewählten Eintrag (Ortsnummer, Titel, Gebäude, Fakten, Aktion, Punktplan), rechts der Tag als nummerierte Liste. Handy: Fläche oben, «Danach» darunter.
- **Navigation:** ab Tablet als Text im Kopf (Heute, Aufträge, Areal, Scannen, Melden). Handy: Leiste unten, Melden in der Mitte.
- **Punktplan:** das Areal als Baukörper aus Punkten (Wände, Flach- oder Satteldach, Fensterreihen pro Stockwerk). SVG, kein WebGL. Gewählt Lime, Arbeit offen Mint. Ersetzt den Lageplan und die 3D-Bühne unter «Areal».
- **Text:** nur Fakten und Befehle. Kein Satz erklärt die Oberfläche. Datum statt Dringlichkeitswort. Hinweise bleiben, wo es um Sicherheit, Datenschutz oder fehlende Verbindung geht.

## Folgen

- `components/punktplan.tsx` neu. `components/lageplan.tsx`, `components/stage/*`, `lib/iso`, `lib/mood`, `lib/look` und die Abhängigkeit three sind entfernt (27.11.2026). maplibre bleibt für das Einrichten.
- Eingerichtete Areale ohne Grundrisse zeigen gleich grosse Körper an der richtigen Lage. Echte Grundrisse und Höhen (swisstopo) sind ein eigener Schritt.
- Melden: vier Kacheln (Defekt, Verschmutzt, Fehlt etwas, Gefahr). Die Art steht als `kind` an der Meldung (frei bei älteren Meldungen); «Gefahr» setzt die Gefahrenmeldung und legt den kritischen Auftrag an. Kachel oder Foto genügt, Text ist freiwillig.
- **Kontrolle vor Ort** (27.11.2026): die Fläche zeigt einen Prüfpunkt (Ortsnummer, Nummer, Frage gross, «In Ordnung» in Lime, «Mangel», «Trifft nicht zu»), daneben alle Punkte als nummerierte Liste. Ohne Leiste unten. Nach einer Antwort folgt der nächste offene Punkt, am Ende die Übersicht mit «Abschliessen».
- **Listen** (27.11.2026): Aufträge, Kontrollen, Inventar und Team im Zeilenformat von «Heute» (Titel, Ort mit Nummer, Zustand), ohne Kasten. Zustand ist Zeichen und Wort ohne Rahmen; Pillen sind Aktionen vorbehalten. Überfällige Kontrollen: Datum mit Fliederpunkt.
- **Zustand eines Objekts** (27.11.2026): vier Farbkacheln wie beim Melden (Gut Mint, Befriedigend Salbei, Mangelhaft Lime, Unsicher Signal).
- Offen: «Areal einrichten», Scannen, «Kontrolle anlegen» und «Objekt erfassen» sind nur über die Tokens umgestellt. Die dunkle Darstellung ist auf dem Handy durchgesehen, nicht freigegeben. Lesbarkeit der dunklen Fläche draussen ist mit Hauswarten zu prüfen.
