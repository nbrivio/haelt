# ADR 0020: Abgleich über Befehle, ein Ausführungskern für Gerät und Server

Datum: 02.12.2026 · Status: angenommen · baut auf ADR 0002 und 0019 auf

## Anlass

Bis 1.0 hatte jedes Gerät seine eigenen Daten. Eine Leitung, die zuweist, und ein Hauswart, der es nicht sieht: so testet kein Team die App. Der Abgleich ist deshalb der erste Schritt des Sprints «Der ganze Tag».

## Entscheid

**Befehle statt Zustände.** Das Gerät schickt nie einen Datensatz, sondern einen Befehl (`packages/domain/src/commands.ts`, z. B. `order.transition`, `issue.create`, `stock.move`). Der Server prüft ihn als unbekannte Eingabe (Zod) und führt ihn selbst aus.

**Ein Kern.** `execute()` (`packages/domain/src/engine.ts`) enthält Rechte, Statusmaschine, Versionsprüfung und alle Folgen (Verlauf, Gefahr → kritischer Auftrag, Wiederholen, Übergabe). Gerät (IndexedDB) und Server (Postgres) rufen dieselbe Funktion mit einem eigenen `Store` auf. Es gibt keine zweite, in SQL nachgebaute Geschäftslogik.

**Gleiche Kennungen.** Neue Einträge bekommen Kennungen aus der Kennung der Operation (`idsFor`). Gerät und Server erzeugen dieselben; nichts muss umgeschlüsselt werden.

**Zeit.** Angelegt = Zeit der Handlung auf dem Gerät (wichtig für Winterdienst und Verlauf), nie in der Zukunft. Geändert (`updated_at`) setzt der Server beim Anlegen und Ändern (Trigger); daran liest das Gerät «geändert seit».

**Server-Funktion `sync`** (`packages/server`, gebündelt nach `supabase/functions/_shared/bundle.js`):
1. Person aus der Anmeldung (Supabase Auth), nie aus der Anfrage; nur aktive Mitglieder des Mandanten.
2. Jede Operation genau einmal (`sync_operations`, Schlüssel zuerst belegt); Wiederholung gibt dieselbe Antwort.
3. Ausführung in einer Transaktion; Aktualisierungen nur mit erwarteter Version (`where version = …`), sonst Konflikt.
4. Fachliche Ablehnung wird festgehalten und gemeldet; ein Ausfall heisst «später nochmals», die folgenden Operationen warten (Reihenfolge bleibt).
5. Fotos: Das Gerät lädt zuerst in den privaten Speicher; der Server nimmt das Foto erst an, wenn die Datei da ist.

**Gerät** (`packages/data/src/sync.ts`): Postausgang in Reihenfolge (Laufnummer) senden, dann pro Tabelle lesen, was sich seit dem letzten Mal geändert hat (mit zwei Minuten Überlappung). Einträge mit eigenen offenen Änderungen bleiben unberührt. Abgelehnte Operationen: neu Angelegtes verschwindet, danach der volle Stand vom Server; die Person sieht unter «Team und Gerät → Abgleich», was nicht übernommen wurde und warum.

**Offline verträglich, wo es geht.** Entnahmen aus dem Lager sind Differenzen (zwei Geräte ergeben zusammen den richtigen Bestand). Alles andere vergleicht Versionen: kein stilles Überschreiben.

**Konto → Person.** Nach der Anmeldung sucht die App die Mitgliedschaft des Kontos (RLS: nur die eigene). Mit Team: echtes Areal, eigene Datenbank pro Konto auf dem Gerät, kein «Wer arbeitet?». Ohne Team: Hinweis und Demo auf Wunsch. Die Demo bleibt lokal und gleicht nie ab.

## Geprüft

- `packages/server/src/sync.test.ts`: Server-Funktionen gegen Postgres mit allen Migrationen (Anmeldung, Idempotenz, Rechte, Konflikte, Fotos, Mandantengrenze, Inventarnummern, Lager, Übergabe, kaputte Eingaben).
- `packages/server/src/e2e.test.ts`: zwei Geräte (IndexedDB) gegen die echte Server-Funktion: Zuweisen, Foto-Nachweis, offline, gleichzeitige Änderung, Rücknahme abgelehnter Einträge.
- Läuft bei jedem Push in der automatischen Prüfung; dort wird auch geprüft, dass `bundle.js` aktuell ist.

## Ausrollen (einmalig, am Mac)

```bash
npx supabase@latest link --project-ref rzsnrimdxcfwtmjzwqmb
npx supabase@latest db push
npx supabase@latest functions deploy sync --no-verify-jwt
npx supabase@latest functions deploy melden --no-verify-jwt
```
Danach `supabase/setup/team-anlegen.sql` im SQL Editor (Konten vorher unter Authentication → Users anlegen).

`--no-verify-jwt`: `sync` prüft die Anmeldung selbst bei Supabase Auth (funktioniert mit den neuen Schlüsseln); `melden` ist bewusst ohne Anmeldung.

## Grenzen

- Kein Realtime: Geräte gleichen nach eigenen Änderungen, alle 45 Sekunden im Vordergrund und beim Wiederverbinden ab.
- Mehrere Teams pro Konto: es gilt das erste.
- Geteilte Geräte mit PIN (ADR 0012) auf Supabase folgen.
