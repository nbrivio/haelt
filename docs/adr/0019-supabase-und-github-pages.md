# ADR 0019: Supabase als Server, Auslieferung über GitHub Pages

Datum: 01.12.2026 · Status: angenommen · ersetzt ADR 0018, sobald die Anmeldung über Supabase in der App ist

## Anlass

Die App soll unter `a-real.ryse-solutions.ch` live gehen, auf GitHub (Domain bei Hostpoint). Die Anmeldung aus ADR 0018 braucht einen Next-Server und läuft auf GitHub Pages nicht. Ausserdem gelten Rechte bisher nur auf dem Gerät (Security-Review 28.11., Befunde 1 bis 3).

## Entscheid

**Auslieferung.** Statischer Export der App auf GitHub Pages, Deploy per GitHub Action, CNAME `a-real.ryse-solutions.ch`. Die App-Hülle ist öffentlich abrufbar; geschützt sind die Daten.

**Server.** Ein eigenes Supabase-Projekt, getrennt von allen anderen Konten, Region Zürich (`eu-central-2`).

**Anmeldung.** Pro Person mit E-Mail und Passwort. Selbstregistrierung ist aus; Konten legt die Leitung an (zum Start von Hand). Für geteilte Geräte folgt der schnelle Wechsel mit kurzer PIN (ADR 0012), die Oberfläche bleibt.

**Datenmodell** (`supabase/migrations`):
- Jede Zeile trägt `org_id`. Primärschlüssel `(org_id, id)`, Fremdschlüssel zusammengesetzt: ein Verweis in einen fremden Mandanten ist in der Datenbank unmöglich.
- Kennungen bleiben die des Geräts (UUID, Demo-Kennungen), damit der Postausgang ohne Umschlüsseln synchronisiert.

**Lesen** über Row Level Security: nur aktive Mitglieder des Mandanten. Aufträge sieht die Reinigung nur, wenn sie ihr gehören (Recht `order.viewAll`). Den Postausgang sieht jede Person nur für sich.

**Schreiben** nur über den Server. Angemeldete Nutzer haben ausschliesslich Leserechte. Jede Änderung geht als Operation aus dem Postausgang an eine Server-Funktion, die
1. Person und Rolle aus der Sitzung bestimmt, nie aus der Anfrage,
2. die Operation mit dem Paket `domain` prüft (dieselbe Statusmaschine und dieselben Rechte wie im Client),
3. mit erwarteter Version speichert und die Antwort unter dem Idempotenzschlüssel ablegt (`sync_operations`).

Damit gibt es genau einen Schreibweg und keine zweite, in SQL nachgebaute Geschäftslogik.

**Zweites Netz in der Datenbank.** Prüfregeln und Trigger halten das Wichtigste auch bei einem Fehler im Server: Version steigt genau um eins (sonst Konflikt), Kennung und Mandant sind unveränderlich, Verläufe (`order_events`, `asset_events`, `control_runs`, Fotos, Postausgang) lassen sich nicht ändern oder löschen, kritische Aufträge brauchen ein Foto und eine Prüfung durch eine andere Person.

**Fotos** im privaten Speicher `fotos`, Pfad `<org_id>/<foto_id>`, höchstens 10 MB, nur JPEG, WebP, PNG. Hochladen nur in den eigenen Mandanten, ändern und löschen nur der Server, ausgeliefert über signierte Adressen.

## Geprüft

`scripts/db-test.sh` spielt die Migrationen auf ein leeres Postgres mit nachgebildeten Supabase-Teilen und prüft 39 Fälle: Mandantentrennung, Sicht pro Rolle, inaktive und anonyme Zugriffe, kein direktes Schreiben, Regeln als zweites Netz, Fotopfade. Läuft bei jedem Push in der automatischen Prüfung (`.github/workflows/pruefung.yml`). Gegenprobe: eine absichtlich zu weite Regel und fehlende Rechteentzüge fallen auf.

## Folgen

- Sicherheits-Header aus `next.config.ts` setzt GitHub Pages nicht. CSP als Meta-Tag; Schutz vor Einbettung (`frame-ancestors`, `X-Frame-Options`) entfällt.
- `src/proxy.ts` und die Route Handler aus ADR 0018 entfallen mit dem statischen Export.
- Die Server-Funktion bündelt `packages/domain` beim Deploy; der Client lädt nur noch mit dem öffentlichen Schlüssel.
- Wetter später über den Server (Lizenz Open-Meteo, Security-Review Befund 8).
- Datenschutzerklärung und Impressum vor dem ersten echten Areal.
