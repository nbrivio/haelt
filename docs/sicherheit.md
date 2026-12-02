# a—real · Sicherheit und Datenschutz

Stand 03.12.2026 · gilt ab Version 1.6 · Grundlage für Revision und Datenschutz-Audit

## 1. Welche Daten wir halten

| Klasse | Beispiele | Schutz |
|---|---|---|
| Personendaten | Namen und Rollen im Team, Abwesenheiten, Kontakt bei Meldungen von aussen | RLS pro Mandant; Kontakt zusätzlich feldverschlüsselt, Lesen nur Leitung, Lesen protokolliert, Löschung nach 180 Tagen |
| Betriebsdaten | Orte, Aufträge, Meldungen, wiederkehrende Arbeit, Inventar, Lager, Zählerstände | RLS pro Mandant, Prüfpfad |
| Fotos | Belege und Meldungen | privater Speicher, Zugriff pro Mandant, Standortdaten im Bild werden vor dem Hochladen entfernt |
| Zugang | Anmeldung per E-Mail | Supabase Auth, keine Passwörter in a—real |

## 2. Schichten

1. **Unterwegs:** nur HTTPS/TLS, Inhaltsrichtlinie (CSP) im Browser, Verbindungen nur zu a—real, Supabase, Wetter und Adressdienst des Bundes.
2. **Auf Platte:** Datenbank, Backups und Speicher mit AES-256 (Supabase).
3. **Im Feld:** Personendaten mit AES-256 (pgcrypto), Schlüssel im Supabase Vault.
4. **Zugriff:** Row Level Security auf jeder Tabelle; Geräte lesen nur ihren Mandanten; geschrieben wird ausschliesslich über die Server-Funktionen, die jeden Befehl gegen Rolle, Version und Regeln prüfen.
5. **Nachvollziehbarkeit:** Prüfpfad `audit.log` mit Hash-Kette, unveränderbar, prüfbar mit `audit.verify(org)`.
6. **Datensparsamkeit:** Meldungen von aussen ohne Konto, nur ein freiwilliger Kontakt; Löschung nach 180 Tagen; Fotos ohne Standortdaten.

## 3. Schlüssel

- Feldschlüssel `a_real_feldschluessel` im Supabase Vault, erzeugt beim Einspielen der Migration, 256 Bit.
- Nur die Datenbankfunktionen `private.field_key()` (Eigentümer `postgres`) lesen ihn; Geräte und Server-Code sehen ihn nie.
- **Wechsel** (jährlich oder bei Verdacht): neuen Schlüssel im Vault anlegen, alle Chiffrate in einer Transaktion umschlüsseln (`pgp_sym_decrypt` mit alt, `pgp_sym_encrypt` mit neu), alten Schlüssel löschen. Der Wechsel steht im Prüfpfad.

## 4. Prüfpfad

- Jede Einfügung, Änderung und Löschung an Fachdaten; dazu jedes Lesen eines Kontakts.
- Felder: Zeit (UTC, Mikrosekunden), Mandant, Tabelle, Datensatz, Art, handelnde Person (Mitglied, Konto oder Systemrolle), geänderte Felder (Chiffrate als «[verschlüsselt]»).
- Hash-Kette pro Mandant: `hash = SHA-256(vorheriger Hash ‖ Eintrag)`. Ändern, Löschen und Leeren lösen einen Fehler aus, auch für den Eigentümer.
- Prüfung: `select * from audit.verify('<org>');` → Anzahl Einträge, intakt ja/nein, erster manipulierter Eintrag.

## 5. Einstellungen in Supabase (vor einer Prüfung bestätigen)

- [ ] Region in der EU oder Schweiz, im Vertrag festgehalten (Datenbearbeitungsvertrag mit Supabase)
- [ ] Point-in-Time-Recovery eingeschaltet (Pro-Plan), Wiederherstellung einmal geübt
- [ ] SSL erzwingen («Enforce SSL on incoming connections»)
- [ ] Netzwerk-Einschränkung für direkte Datenbankverbindungen
- [ ] Zwei-Faktor-Anmeldung für alle Konten im Supabase-Dashboard und auf GitHub
- [ ] pg_cron eingeschaltet (für die Löschung nach 180 Tagen)
- [ ] Schutz vor geleakten Passwörtern und Rate Limits in Auth aktiv
- [ ] Security Advisor im Dashboard ohne offene Warnungen

## 6. Organisatorisch

- Zugriffe auf das Dashboard jährlich prüfen, Rollen im Team bei Austritt sofort deaktivieren.
- Vorfall: Zugang sperren, Prüfpfad sichern (`audit.verify`), betroffene Schulen innert 72 Stunden informieren, EDÖB bei hohem Risiko.
- Datenschutzerklärung und Impressum für die öffentliche Meldeseite (offen, siehe Baustand).
