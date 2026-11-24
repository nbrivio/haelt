# ADR 0002: Lokales Repository und Postausgang vor dem Backend

Datum: 24.11.2026 · Status: angenommen

## Entscheid
Die Oberfläche arbeitet gegen die Schnittstelle `Repository`. Die erste Implementierung speichert in IndexedDB, eine Datenbank pro Mandant und Benutzerschlüssel. Jede Änderung wird zusätzlich als Operation mit Idempotenzschlüssel und erwarteter Version im Postausgang abgelegt.

Das Backend entsteht in einem eigenen Supabase-Konto, getrennt von allen anderen Projekten.

## Begründung
Der vertikale Schnitt lässt sich so vollständig prüfen, bevor Hosting, Region und Verträge geklärt sind. Die spätere Synchronisation überträgt den Postausgang, ohne dass die Oberfläche umgebaut wird.

## Grenzen, die offen ausgewiesen werden
- Ohne Server gibt es keine Mandantentrennung im sicherheitsrelevanten Sinn. Die Rechteprüfung im Client ist Komfort, keine Autorität.
- Der Browser kann lokalen Speicher verwerfen. Vor echten Daten braucht es Synchronisation und einen sichtbaren Hinweis auf ungesicherte Änderungen.
- Eine Gefahrenmeldung gilt erst nach Serverbestätigung als zugestellt. Die Oberfläche sagt das ausdrücklich.
