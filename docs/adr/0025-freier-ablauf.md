# ADR 0025: Freier Ablauf

Datum: 02.12.2026 · Status: angenommen (Product Owner, 02.12.2026) · ersetzt die Führung aus ADR 0014 (Rundgang nach Gebäude, «Als Nächstes»)

## Anlass

Kundentest 1.2 (Projektdokument `kundentest-1-2-freier-ablauf-2026-12-02`): Hauswarte arbeiten nicht in der Reihenfolge, die eine App vorschlägt. Sie wissen, wo sie gerade sind, was der Lehrer im Gang gesagt hat und was zuerst muss. Der Rundgang mit «Jetzt» und «Als Nächstes» wurde als Bevormundung erlebt; Checklisten Punkt für Punkt ebenso.

## Grundsatz

a—real zeigt, was ansteht, und hält fest, was getan ist. Die Reihenfolge bestimmt der Hauswart. Geführt wird nur, wo Sicherheit oder Nachweis es verlangen (Gefahr, kritischer Mangel, Vier-Augen-Prüfung).

## Entscheid

- **Startseite «Offen»** statt «Heute»: eine Liste aus Aufträgen, fälliger wiederkehrender Arbeit, neuen Meldungen (Leitung) und «Nachbestellen». Gruppen nach Zeit: Sofort (Gefahr), Neu gemeldet, Überfällig, Heute, Diese Woche, Später. Filter in einer Zeile: Alle/Meine, Gebäude, Gefahr; Alle/Meine und die Ansicht bleiben auf dem Gerät.
- **Erledigen in einem Tipp**, wo kein Nachweis nötig ist: Aufträge, die der Hauswart ohne Foto abschliessen darf (zuweisen, starten, abschliessen in einem Zug), und wiederkehrende Arbeit ohne Checkliste. Gefahr und kritische Aufträge öffnen immer den Auftrag. Rückmeldung mit «Ansehen».
- **Plan als Ansicht**: Punktplan mit offenen Punkten; ein Tipp auf ein Gebäude filtert die Liste.
- **Checklisten ohne Reihenfolge**: alle Punkte als Liste, beliebig abhaken. «Alles in Ordnung» setzt die offenen Punkte auf in Ordnung; nur ein Mangel braucht eine Notiz. Zählerpunkte nehmen den Wert direkt. Der Zwischenstand bleibt auf dem Gerät (`a-real.checkliste.<Plan>`). Abschliessen geht jederzeit; offene Punkte werden als «nicht geprüft» (`open`) festgehalten und im Nachweis ausgewiesen. Dazu Bemerkung und Aufwand.
- Nach dem Abschluss eines Auftrags: «Zurück zu Offen», kein Vorschlag.

## Folgen

- `buildTour`, `TourList`, `Stage` und «Als Nächstes» sind entfernt; der Wetterhinweis bleibt (`components/home/weather-hint.tsx`).
- `ControlResultValue` kennt `open`; `checkResults` prüft nur erfasste Punkte.
- Die Logik der Liste ist testbar in `apps/web/src/lib/open.ts`.
