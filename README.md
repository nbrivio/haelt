# haelt

**hält. Damit alles läuft.** Betrieb, Inventar und Aufträge für Hauswartungsteams. Web-first, installierbare PWA, Deutsch (Schweiz).

Verbindliches Briefing: Master Product Specification v2.0.

## Stand

Stufe 0 (Fundament und Demo) plus der vertikale Schnitt gegen ein **lokales** Repository.

Funktioniert heute, im Browser, ohne Server:

- Objekt erfassen mit Inventarnummer, nicht erratbarem QR-Token und druckbarem Etikett
- Scannen per Kamera (wo der Browser es kann) oder Eingabe der Inventarnummer; Etikett-Link `/scan?c=…` öffnet das Objekt direkt
- Meldung erfassen mit Foto (verkleinert, ohne EXIF), Entwurf übersteht Neuladen
- Gefahrenmeldung erzeugt sofort einen kritischen Auftrag
- Leitung macht aus einer Meldung einen Auftrag und weist zu
- Auftrag: übernehmen, starten, blockieren, zur Prüfung geben, bestätigen, zurückweisen, wieder eröffnen, abbrechen
- Kritische Aufträge: Abschluss nur mit Foto und Prüfung durch eine zweite Person
- Historie am Objekt und Verlauf am Auftrag
- Rollen Leitung, Hauswartung, Reinigung mit unterschiedlichen Rechten
- Jede Änderung liegt mit Idempotenzschlüssel im Postausgang

Bewusst noch nicht vorhanden:

- **Kein Server, keine Anmeldung, keine Synchronisation.** Der «zweite Benutzer» wird auf demselben Gerät simuliert (Seite Team). Niemand wird benachrichtigt.
- Kein Service Worker: die App ist installierbar, läuft aber nicht ohne Netz an. Daten bleiben lokal erhalten.
- Kein Plan, keine Wartung, Reinigung, Material, Belegung, Berichte, kein OCR, keine KI.
- Icon und Wortmarke sind Platzhalter, kein freigegebenes Logo. PNG-Icons für iOS fehlen.
- Inter ist nicht eingebunden; es greift die Systemschrift.

## Starten

Voraussetzung: Node.js 22 oder neuer.

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # Domäne und Datenschicht
npm run typecheck
npm run build
```

Kamera und Installation als App brauchen HTTPS oder `localhost`.

## Aufbau

```text
apps/web/            Next.js (App Router), Oberfläche und Features
packages/domain/     Schemas (Zod), Statusmaschine für Aufträge, Rechte, Bezeichnungen
packages/data/       Repository-Schnittstelle, IndexedDB-Implementierung, Postausgang, Demo-Mandant
docs/adr/            Architekturentscheide
```

Die Oberfläche spricht nur mit der Schnittstelle `Repository`. Die Regeln für Aufträge stehen als reine Funktion in `packages/domain/src/transitions.ts`; Server und Client werden dieselbe Funktion verwenden.

## Demo-Daten

Der Demo-Mandant «Primarschule Roggwil (Demo)» ist in der Oberfläche gekennzeichnet. Die fünf Bereiche stammen von der öffentlichen Infrastruktur-Seite der Schule. Räume, Objekte, Personen und Aufträge sind erfunden. Es besteht keine Kundenbeziehung.

## Nächste Stufe

Stufe 1, Server-Fundament in einem eigenen, getrennten Supabase-Konto: Anmeldung, Mitgliedschaften, Migrationen mit Row Level Security, privater Medienspeicher, Synchronisation des Postausgangs, Test mit zwei Mandanten. Erst danach echte Daten.
