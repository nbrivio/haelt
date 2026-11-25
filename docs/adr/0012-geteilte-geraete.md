# 0012 · Geteilte Geräte: «Wer arbeitet?»

Datum: 25.11.2026 · Status: angenommen (Version 0.9)

## Kontext

Hauswarte bestätigen: Geräte werden geteilt. Bisher lag die Person nur im Tab-Speicher; nach dem Schliessen der App fiel sie auf die Leitung zurück. Auf einem geteilten Gerät arbeitete die nächste Person so unter falschem Namen und mit Leitungsrechten.

## Entscheid

- **Kein Rückfall** auf eine Rolle. Ohne gültige Person erscheint «Wer arbeitet?» mit grossen Kacheln (Name, Rolle, offene Aufträge), die zuletzt aktive Person zuerst.
- **Modus pro Gerät** (unter «Team und Gerät»): *Geteilt* fragt nach 30 Minuten ohne Bedienung (Standard), *Pro Schicht* beim ersten Öffnen am Tag, *Persönlich* nie. Logik als reine Funktion `needsPerson` (getestet).
- **Person oben rechts** ist immer sichtbar (Kürzel, ab 640 px mit Name). Ein Tipp öffnet: wechseln zu, «Gerät übergeben», «Rückmeldung geben», «Team und Gerät».
- Fragt das Gerät nach einer Pause und es kommt **dieselbe Person** zurück, bleibt die Arbeit stehen (die Seite wird nur verdeckt, nicht neu geladen). Wählt eine **andere Person**, geht es zurück zum Start, damit keine halbfertige Eingabe der vorherigen Person stehen bleibt.
- Speicher: `localStorage` `a-real.geraet.person` (Person, seit, zuletzt aktiv) und `a-real.geraet.modus`. Aktivität wird höchstens einmal pro Minute und beim Wechsel in den Hintergrund geschrieben.

## Grenzen

Ohne Server ist das keine Anmeldung, nur eine Zuordnung. Mit Supabase kommen eigene Konten; für geteilte Geräte ist ein schneller Wechsel mit kurzer PIN vorgesehen, die Oberfläche bleibt dieselbe. Bis dahin sieht jede Person auf dem Gerät alle Demo-Daten.
