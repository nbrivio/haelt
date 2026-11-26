# a—real

**Dein ganzes Areal. Ein System.** Aufträge, Meldungen, Inventar und Areal für Hauswartungsteams. Web-first, installierbare PWA, Deutsch (Schweiz).

Technische Schreibweise: `a-real`. Designgrundlage: `_Design/a-real-brand-kit/BRAND-IDENTITY.md` (Tokens, Logos, Icons, Formen). Funktionales Briefing: Master Product Specification v2.0.

## Stand

Stufe 0 (Fundament und Demo) plus der vertikale Schnitt gegen ein **lokales** Repository.

Funktioniert heute, im Browser, ohne Server:

- **Übersicht:** Gefahren, Stand im Areal (offen, überfällig, neue Meldungen), meine Aufträge, zur Prüfung, ohne Zuständigkeit
- **Areal:** Gebäude, Aussenzonen, Räume; Areal einrichten mit amtlicher Adresssuche, Karte, Gebäudewahl mit EGID, 3D-Vorschau
- **Aufträge:** übernehmen, starten, blockieren, zur Prüfung geben, bestätigen, zurückweisen, wieder eröffnen, abbrechen; kritische Aufträge nur mit Foto und Prüfung durch eine zweite Person
- **Meldungen:** im Eingang der Aufträge; Leitung macht per Tippen einen Auftrag daraus (wer, wie dringend, bis wann) oder schliesst sie begründet; erfassen mit Foto (verkleinert, ohne EXIF), Entwurf übersteht Neuladen; Gefahr erzeugt sofort einen kritischen Auftrag; die Leitung macht aus Meldungen Aufträge
- **Inventar:** Objekt erfassen mit Inventar-ID (`INV-0001`), nicht erratbarem QR-Token und druckbarem Etikett mit Signet; Zustand vor Ort mit einem Tipp beurteilen; Filter «Handlungsbedarf» und «Nie beurteilt»
- **Scannen:** per Kamera auf allen Geräten (eigener Leser des Browsers, sonst jsQR, z. B. Safari auf iPhone) oder per Inventar-ID; zuletzt geöffnete Objekte
- Rollen Leitung, Hauswartung, Reinigung; jede Änderung liegt mit Idempotenzschlüssel im Postausgang

Bewusst noch nicht vorhanden:

- **Kein Server, keine Anmeldung, keine Synchronisation.** Die zweite Person wird auf demselben Gerät simuliert (Team). Niemand wird benachrichtigt.
- Kein Service Worker: installierbar, startet aber nicht ohne Netz.
- Kein Arealplan, keine Rundgänge, Wartung, Reinigung, Rapporte, kein OCR, keine KI.
- Schrift: Archivo und IBM Plex Mono, beide frei lizenziert (OFL, ADR 0011). GT America bleibt Option für später.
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
apps/web/            Next.js (App Router), Oberfläche
apps/web/public/brand/  Logos, App-Icons, Icon-Sprite, Formen aus dem Brand Kit (nicht von Hand ändern)
packages/domain/     Schemas (Zod), Statusmaschine, Rechte, Bezeichnungen, Areal-Onboarding
packages/data/       Repository-Schnittstelle, IndexedDB, Postausgang, Geodienste des Bundes, Demo-Mandant
docs/adr/            Architekturentscheide
_Design/             Brand Kit (Quelle der Wahrheit für Gestaltung)
```

Version 0.9 (Test mit Hauswarten): Handy zeigt «Heute» zuerst und das Areal auf Abruf, Tablet zweispaltig, «Wer arbeitet?» für geteilte Geräte (ADR 0012), Rufnamen und Tagesende (ADR 0013), Darstellung «Dunkel» wählbar (Nachtrag ADR 0009), Rückmeldungen in der App. Testablauf: `docs/geraetetest-0-9.md`.

Seit 1.0-rc.1 ist «Heute» die Hauptseite (Rundgang nach Gebäude), das Areal ein eigener Ort mit Lageplan und 3D auf Wunsch (ADR 0014, ersetzt 0006).

Navigation (Dock, immer beschriftet): Heute, Aufträge, Scannen, Areal und die Handlung «Melden»; Suchen im Kopf. Meldungen liegen als «Eingang» bei den Aufträgen. Inventar, Gebäude und Räume sowie Team über Suchen (⌘K) und über das Areal. Siehe ADR 0008. Farben und Masse nur über die Tokens in `apps/web/src/app/globals.css`, Icons nur aus dem Sprite über `<Icon name="…" />`.

## Demo-Daten

Der Demo-Mandant «Primarschule Roggwil» ist in der Oberfläche als Demo gekennzeichnet. Die fünf Bereiche stammen von der öffentlichen Infrastruktur-Seite der Schule. Räume, Objekte, Personen und Aufträge sind erfunden. Es besteht keine Kundenbeziehung.

## Nächste Stufe

Stufe 1, Server-Fundament in einem eigenen, getrennten Supabase-Konto: Anmeldung, Mitgliedschaften, Migrationen mit Row Level Security, privater Medienspeicher, Synchronisation des Postausgangs, Test mit zwei Mandanten. Erst danach echte Daten.
