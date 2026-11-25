# 0013 · Orte wie im Alltag finden, Tagesende pro Team

Datum: 25.11.2026 · Status: angenommen (Version 0.9)

## Kontext

Bestätigt: Orte werden mit Namen und Nummern genannt, oft mit eigenen Rufnamen («LZ», «Altbau»). Die Suche fand «104» zwar, setzte die exakte Nummer aber nicht zuerst. Termine «heute» waren fix 17:00, «morgen» und «bis Freitag» 12:00; bei frühem Arbeitsbeginn wird «überfällig» erst sichtbar, wenn niemand mehr da ist.

## Entscheid

- **Rufnamen:** `Location.aliases` (optional, rückwärtskompatibel), höchstens 8 à 32 Zeichen, ohne Doppel zu Name oder Nummer (`cleanAliases`). Pflegen dürfen Leitung und Hauswartung (`location.name`), unter «Gebäude und Räume» mit dem Stift. Postausgang `location/aliases`, Versionsprüfung.
- **Suche:** eine Funktion `searchScore`/`rankBy` für «Ort wählen» und Befehlsleiste. Exakte Nummer und Rufname zuerst, dann Nummernteil («104» in «B02-104»), Name, Wortanfänge; mehrere Wörter müssen alle passen («zimmer 104»). Ohne Akzente. Enter nimmt den ersten Treffer.
- **Tagesende:** `Organization.dayEnd` (HH:MM, Standard 17:00), nur Leitung (`updateOrg`, Postausgang `organization/settings`). «Heute», «Morgen», «Bis Freitag» sind um diese Zeit fällig (`dueAtFor`). «Heute» nach Tagesende wird nicht sofort überfällig, sondern Ende Kalendertag; «Bis Freitag» am Freitag nach Tagesende meint den nächsten Freitag. Mängel aus Kontrollen sind am Folgetag zum Tagesende fällig.
- Demo: Rufnamen für alle Gebäude und mehrere Räume, zweite Hauswartin (L. Rossi), einmalig auch auf bestehenden Demo-Geräten.

## Offen

Tagesende pro Person oder Wochentag; Rufnamen aus der Suche heraus vorschlagen, wenn nichts gefunden wird.
