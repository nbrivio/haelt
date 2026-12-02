# ADR 0024: Areal verwalten

Datum: 02.12.2026 · Status: angenommen

## Anlass

Ein Areal ändert sich nach dem Einrichten: andere Adresse oder Lage, ein Pavillon kommt dazu, ein Zimmer wird zum Werkraum, ein Velounterstand soll als Ort gelten. Bisher ging das nur beim einmaligen Einrichten.

## Entscheid

Seite `/areal/verwalten` (aus «Areal» und der Suche):

- **Areal:** Name, Adresse und Lage. Die Adresse kommt aus dem amtlichen Adressverzeichnis; ihre Koordinate wird zur Lage des Areals (Wetter, Kartenausschnitt). Link zur Landeskarte zum Prüfen. Gebäude bleiben, wo sie sind.
- **Gebäude und Aussenzonen** (Leitung): hinzufügen, umbenennen, Code ändern, Adresse setzen (mit EGID, wenn das Verzeichnis eines kennt), archivieren.
- **Räume und Plätze** (Leitung und Hauswartung): hinzufügen mit vorgeschlagenem Code (B02-1, B02-2 …), umbenennen, in ein anderes Gebäude verschieben, archivieren, zurückholen.
- Zwei Befehle im Kern: `location.create`, `location.update` (ADR 0020). Geprüft auf Gerät und Server: Code eindeutig, Hierarchie Areal → Gebäude/Zone → (Stockwerk →) Raum, keine Kreise, EGID nur einmal.
- **Archivieren nur ohne Offenes:** keine Orte darin, keine offenen Aufträge, keine aktiven Objekte, Kontrollen oder Material. Sonst eine Meldung, was zuerst zu verschieben ist. Archivieren schaltet den QR für Meldungen aus. Der Verlauf bleibt.

## Nicht

Gebäude per Karte aus dem Register nachträglich wählen (geht weiterhin über «Areal einrichten» für ein weiteres Areal), Grundrisse.
