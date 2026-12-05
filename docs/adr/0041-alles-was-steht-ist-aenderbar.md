# ADR 0041: Was angezeigt und gespeichert wird, lässt sich ändern

Status: angenommen · 6. Dezember 2026

## Ausgangslage

Auf der Objektseite standen Hersteller und Seriennummer, ändern liess sich nur Anschaffung und Nutzungsdauer. Hersteller und Notiz liessen sich gar nie erfassen. Ein Auftrag war nach dem Anlegen in Titel, Ort, Termin und Dringlichkeit fest.

## Entscheid

1. Objekt: «Angaben bearbeiten» ändert Name, Kategorie, Standort, Hersteller, Seriennummer, Anschaffung, Nutzungsdauer und Notiz (Befehl `asset.edit`). Die Historie nennt jede Änderung mit dem neuen Wert; ein Umzug bekommt einen eigenen Eintrag. Unverändert speichern schreibt nichts.
2. Auftrag: die Leitung korrigiert Titel, Ort, Termin und Dringlichkeit, solange er läuft (Befehl `order.edit`). Der Verlauf zeigt «Bearbeitet» mit der Änderung.
3. Nicht frei änderbar bleibt, was einen eigenen Schritt hat oder ein Beleg ist: Zustand (Beurteilung), Inventar-ID und QR (Etikett), Zuweisung, Status und Ergebnis eines Auftrags, der Text einer Meldung.
4. Ein Test (`editierbar.test.ts`) vergleicht die gespeicherten Felder mit den änderbaren. Ein neues Feld ohne Formular oder Begründung lässt ihn fehlschlagen.

## Nachtrag 1.17: Kontaktperson bei der Firma

Firmen haben neu das freiwillige Feld «Kontaktperson» (Spalte `contacts.person`, Migration `20261206010000_kontaktperson.sql`). Der Server schreibt das Feld nur, wenn es gesetzt ist oder war; so läuft er auch, bevor die Migration eingespielt ist.

## Offen

Personen (Name, Rolle, aktiv) haben noch keine Verwaltung in der App. Das ist ein eigenes Thema mit Einladung und Anmeldung.
