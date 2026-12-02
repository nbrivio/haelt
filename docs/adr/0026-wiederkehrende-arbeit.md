# ADR 0026: Wiederkehrende Arbeit

Datum: 02.12.2026 · Status: angenommen (Product Owner, 02.12.2026)

## Anlass

Bis 1.2 gab es zwei Wege für Wiederkehrendes: Kontrollpläne (nur mit Checkliste, Intervall in Tagen) und Aufträge mit «Wiederholen» (ohne Saison, ohne Aufwand). Hauswarte wollen Rasen mähen, Wartung Spielplatz, Abfall bereitstellen selbst erfassen, mit Saison, Aufwand und zuständiger Person, und sehen, wie viel Einsatz jeder Monat braucht.

## Entscheid

- **Ein Modell**: der Kontrollplan wird zur wiederkehrenden Arbeit. Ohne Punkte ist es eine Arbeit (`kind = work`), mit Punkten eine Kontrolle. Die Wörter für Nutzer bleiben Meldung, Auftrag, Kontrolle; die Liste heisst «Wiederkehrend».
- **Rhythmus** (`schedule`): alle n Tage, Wochen, Monate oder Jahre; Wochentag und Uhrzeit aus der ersten Fälligkeit, Tag im Monat festgehalten (31. → 28.2. → 31.3.); optional Saison von–bis (über den Jahreswechsel möglich) und «nur Montag bis Freitag» für tägliche Arbeit.
- **Einsatz**: geschätzter Aufwand pro Mal (`estimateMinutes`) und zuständige Person (`ownerId`, leer = Team). Optional ein Objekt (`assetId`).
- **Erledigen** erzeugt einen Durchgang (`control.complete`, mit Bemerkung und Minuten) und rechnet die nächste Fälligkeit im Rhythmus (`nextOccurrence`), ausserhalb der Saison auf deren Beginn (`toSeason`).
- **Aussetzen** (`control.planPause`) bis zu einem Datum, für Ferien und Umbau; Termine bis dahin fallen weg. **Ändern** (`control.planUpdate`), **Beenden** (inaktiv, Verlauf bleibt).
- **Jahresplan**: zwölf Monate, Termine pro Arbeit (`occurrences`) und Stunden pro Monat aus dem Aufwand.
- **Migration** (Gerät und Server): offene Aufträge mit Wiederholen werden zu einer wiederkehrenden Arbeit `r-<Auftrag>` mit nächster Fälligkeit nach dem offenen Auftrag; der Auftrag verliert das Wiederholen. Neue Aufträge haben kein Wiederholen mehr; «Als wiederkehrende Arbeit erfassen» führt zum Formular.

## Datenbank

`20261202175900_art_arbeit.sql` (Enum-Wert `work`, eigene Transaktion) und `20261202180000_wiederkehrende_arbeit.sql` (Spalten, Prüfungen, Fremdschlüssel im Mandanten, Übernahme). Geprüft in `supabase/tests/rls.test.sql`.

## Nicht

Ferienkalender der Schule (Aussetzen von Hand genügt für den Start), Zuweisung pro Termin, Aufwand aus Zeiterfassung.
