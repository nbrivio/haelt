# ADR 0031: Sicherheit, Prüfpfad, Verschlüsselung

Datum: 02.12.2026 · Status: angenommen

## Anlass

a—real hält Daten von Schulen: Personen, Abwesenheiten, Meldungen von Lehrpersonen mit Kontakt, Fotos aus Gebäuden. Die Daten müssen einer Revision und einem Datenschutz-Audit (DSG, bei Bedarf DSGVO) standhalten.

## Entscheid

Verteidigung in Schichten (Details in `docs/sicherheit.md`):

1. **Verschlüsselung auf Platte und unterwegs:** Supabase verschlüsselt Datenbank, Backups und Speicher mit AES-256; Verbindungen nur über TLS.
2. **Feldverschlüsselung für Personendaten:** Kontaktangaben bei Meldungen von aussen liegen nur als AES-256-Chiffrat (pgcrypto) in `issues.reporter_contact_enc`. Der Schlüssel liegt im Supabase Vault, nie im Code und nie bei den Geräten. Lesen nur die Leitung über `public.reporter_contact()`; jedes Lesen steht im Prüfpfad. Ein Trigger verschlüsselt jeden neuen Wert, bevor er gespeichert wird.
3. **Mandantentrennung und kleinste Rechte:** RLS auf allen Tabellen (unverändert), Geräte lesen nur, geschrieben wird ausschliesslich über die Server-Funktionen mit Prüfung jedes Befehls.
4. **Prüfpfad (`audit.log`):** jede Änderung an Fachdaten mit Zeit, Mandant, Tabelle, Datensatz, Art, handelnder Person und geänderten Feldern. Pro Mandant als SHA-256-Hash-Kette verknüpft; Ändern, Löschen und Leeren sind gesperrt, auch für den Eigentümer. `audit.verify(org)` prüft die Kette und nennt den ersten manipulierten Eintrag. Lesen: nur die Leitung des Mandanten.
5. **Aufbewahrung:** Kontakte abgeschlossener Meldungen werden nach 180 Tagen gelöscht (`private.purge_contacts`, täglich über pg_cron, wenn eingeschaltet).

## Warum nicht alles einzeln verschlüsseln

Jedes Feld zu verschlüsseln würde Suche, Sortierung, Berichte und die Prüfung der Regeln in der Datenbank verhindern, ohne gegen den wahrscheinlichsten Angriff (gestohlene Anmeldung) zu helfen. Deshalb: alles auf Platte verschlüsselt, Personendaten zusätzlich im Feld, Zugriff über RLS und Prüfpfad nachvollziehbar.

## Folgen

- Migration `20261203000000_sicherheit.sql`; der Schlüssel wird beim Einspielen im Vault erzeugt.
- Server setzt pro Befehl `a_real.actor` (wer handelt).
- Tests: 14 Datenbankprüfungen (verschlüsselt, Lesen nur Leitung, Kette intakt, Manipulation erkannt, unveränderbar).
