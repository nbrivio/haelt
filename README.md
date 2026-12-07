# a—real

**Dein ganzes Areal. Ein System.** Aufträge, Meldungen, Inventar und Areal für Hauswartungsteams. Web-first, installierbare PWA, Deutsch (Schweiz).

Technische Schreibweise: `a-real`. Designgrundlage: `_Design/a-real-brand-kit/BRAND-IDENTITY.md` (Tokens, Logos, Icons, Formen). Funktionales Briefing: Master Product Specification v2.0.

## Stand (1.19, 06.12.2026)

Live unter a-real.ryse-solutions.ch (GitHub Pages, statischer Export), Server Supabase (ADR 0019).

- **Freier Ablauf** (ADR 0025, 0029): «Aufgaben» (bis 1.17 «Offen») mit allem, was ansteht, nach Zeit gruppiert; Erledigen in einem Tipp; Checklisten in beliebiger Reihenfolge mit «Alles in Ordnung».
- **Wiederkehrende Arbeit** (ADR 0026): selbst erfassen mit Rhythmus, Saison, werktags, Aufwand und Person, optional mit Checkliste; Jahresplan mit Einsatz pro Monat; Aussetzen für Ferien.
- **Export** (ADR 0027): Aufträge, Erledigtes, Jahresplan, Kontrollen, Zählerstände, Inventar als Excel, CSV oder PDF, im Browser.
- **Teams gleichen ab** (ADR 0020): Befehle aus dem Postausgang gehen an die Server-Funktion `sync`, die sie mit derselben Logik wie das Gerät ausführt (`packages/domain/src/engine.ts`). Offline arbeiten, Konflikte mit Hinweis statt stillem Überschreiben. Die Demo bleibt lokal.
- **Der ganze Tag** (ADR 0021): Öffnungs- und Schliessrunde, Kontrollen mit Zahlen (Zählerstände), Winterdienst mit Nachweis, Fachfirmen und «Wartet auf Firma».
- **Meldung von aussen** (ADR 0022): QR an der Tür, Formular ohne Konto, Stand per Link.
- **Leitung** (ADR 0023): Lager mit Nachbestellen, Auswertung pro Monat, Monatsrapport und Winterdienst-Nachweis als PDF, Abwesenheit mit Übergabe.
- Areal mit amtlichen Gebäuden (EGID), Punktplan mit Planzeichen, Inventar mit Etiketten und «Ersatz nötig», Scannen, Rollen Leitung, Hauswartung, Reinigung.

Seit 1.3 dazugekommen:

- **Start** (ADR 0028, 0040): «Heute wichtig» als eine Tafel, ab Desktop links neben dem Areal; Erfolgszeichen nach getaner Arbeit.
- **Pflichten und Reinigungsnachweis** (ADR 0038): Pflichten als Vorlagen, «Gereinigt» per QR an der Tür.
- **Öffnen und Schliessen, Anlässe, Bericht mit Zeichnungen** (ADR 0032 bis 0034), Löschen per Wischen.
- **Sicherheit** (ADR 0031): Kontaktangaben verschlüsselt, Prüfpfad mit Hash-Kette.
- **Bedienung** (ADR 0035 bis 0039): kleine Bewegungen, Formularfelder auf React Aria, Seitenplan, Aktionen im Seitenkopf als Zeichen.
- **1.19, polieren statt ausbauen:** Erfolg auch ab Tablet und bei wiederkehrender Arbeit; «Areal» mit demselben Kopf wie «Aufgaben»; Demo mit einem halben Jahr Betrieb; Bericht und Monatsrapport mit Soll und Ist der wiederkehrenden Arbeit.
- **Alles änderbar** (ADR 0041): Objekt, Auftrag und Firmen bearbeiten, Kontaktperson bei Firmen (Migration `20261206010000_kontaktperson.sql`).

Ausgerollt (06.12.2026): alle acht Migrationen auf Supabase, Server-Funktionen `sync` und `melden` auf dem Stand von 1.17. Datenbanktests (`npm run test:db`) laufen lokal und in der Prüfung auf GitHub grün.

Ausrollen der Datenbank und der Server-Funktionen: ADR 0020, Abschnitt «Ausrollen». Erstes Team: `supabase/setup/team-anlegen.sql`.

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
packages/domain/     Schemas (Zod), Befehle und Ausführungskern, Statusmaschine, Rechte, Auswertung
packages/data/       Repository (IndexedDB), Postausgang, Abgleich (sync.ts), Geodienste des Bundes, Demo-Mandant
packages/server/     Server-Funktionen sync und melden (gebündelt nach supabase/functions/_shared)
supabase/            Migrationen, Datenbanktests, Server-Funktionen, Einrichtungsskript
docs/adr/            Architekturentscheide
_Design/             Brand Kit (Quelle der Wahrheit für Gestaltung)
```

Version 0.9 (Test mit Hauswarten): Handy zeigt «Heute» zuerst und das Areal auf Abruf, Tablet zweispaltig, «Wer arbeitet?» für geteilte Geräte (ADR 0012), Rufnamen und Tagesende (ADR 0013), Darstellung «Dunkel» wählbar (Nachtrag ADR 0009), Rückmeldungen in der App. Testablauf: `docs/geraetetest-0-9.md`.

Seit 1.0-rc.1 ist «Heute» die Hauptseite (Rundgang nach Gebäude), das Areal ein eigener Ort mit Lageplan und 3D auf Wunsch (ADR 0014, ersetzt 0006).

Navigation (Dock, immer beschriftet): Start, Aufgaben, Melden (runde Hauptaktion in der Mitte), Scannen, Areal; Suchen im Kopf. Meldungen liegen bei den Aufgaben unter «Neu gemeldet». Inventar, Lager, Firmen und Anlässe beim Areal, Team und Gerät in den Einstellungen. Siehe ADR 0008 und 0042. Farben, Schriftgrössen und Bewegungsdauern nur über die Tokens in `apps/web/src/app/globals.css`, Icons nur aus dem Sprite über `<Icon name="…" />`.

## Demo-Daten

Der Demo-Mandant «Primarschule Roggwil» ist in der Oberfläche als Demo gekennzeichnet. Die fünf Bereiche stammen von der öffentlichen Infrastruktur-Seite der Schule. Räume, Objekte, Personen und Aufträge sind erfunden. Es besteht keine Kundenbeziehung.

## Nächste Stufe

Stufe 1, Server-Fundament in einem eigenen, getrennten Supabase-Konto: Anmeldung, Mitgliedschaften, Migrationen mit Row Level Security, privater Medienspeicher, Synchronisation des Postausgangs, Test mit zwei Mandanten. Erst danach echte Daten.
