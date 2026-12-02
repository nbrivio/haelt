# ADR 0027: Export im Browser

Datum: 02.12.2026 · Status: angenommen (Product Owner, 02.12.2026)

## Anlass

Gemeinden, Schulleitungen und Verwaltungen wollen Listen in Excel, Nachweise als PDF. Bisher gab es nur Monatsrapport und Winterdienst-Nachweis.

## Entscheid

Seite `/export` (Leitung), ein Zeitraum (dieser/letzter Monat, dieses/letztes Jahr, eigener) und Filter (Ort mit allem darunter, Person, Status) für alle Listen:

| Liste | Formate |
|---|---|
| Aufträge (angelegt, fällig oder abgeschlossen im Zeitraum, dazu Offenes) | Excel, CSV |
| Erledigte Arbeiten (Aufträge und wiederkehrende Arbeit, mit Aufwand, Fotos, Link) | Excel, PDF |
| Jahresplan (12 Monate, Stunden pro Monat) | Excel, PDF |
| Kontrollen mit Ergebnis pro Punkt, pro Durchgang mit Unterschriftszeile | PDF, Excel |
| Zählerstände | Excel |
| Inventar (Stand heute) | Excel |
| Monatsrapport, Winterdienst-Nachweis (bestehend) | PDF |

Dazu «Alles in einer Excel-Datei» mit einem Blatt pro Liste.

- **Alles im Browser**, aus den Daten auf dem Gerät; nichts geht an einen Server.
- **Excel ohne Fremdpaket** (`apps/web/src/lib/xlsx.ts`): ZIP ohne Kompression mit minimalem SpreadsheetML. Echte Datumswerte, Zahlen als Zahlen, Kopfzeile fixiert, Autofilter, Links anklickbar, Summenzeile. Grund: das verbreitete Paket hat offene Sicherheitsmeldungen und ist für diesen Umfang zu gross.
- **CSV** für Excel in der Schweiz: Semikolon, UTF-8 mit BOM.
- **PDF** über die Druckansicht `/export/druck` (A4, quer bei breiten Listen) und «Als PDF sichern», wie der Monatsrapport (ADR 0023). Leere Spalten fallen in der Druckansicht weg.
- Fotos erscheinen als Anzahl mit Link zum Auftrag in der App, nicht als ablaufende Datei-Links.
- Dateiname: `<Organisation>_<Liste>_<von>_bis_<bis>`.
