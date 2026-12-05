# ADR 0034: Bericht mit Zeichnungen

Datum: 05.12.2026 · Status: angenommen

## Anlass

Der Bericht zeigte den Monat als Zahlen und Listen. Für die Leitung fehlte der Blick, den eine Zahl allein nicht gibt: wird der Stapel grösser oder kleiner, wie war es in den Monaten davor, läuft die wiederkehrende Arbeit im Takt. Gewünscht ist mehr Dashboard mit Zeichnungen und kleinen Bewegungen, ohne dass die Seite unübersichtlich wird.

## Entscheid

1. **Zeichnungen in der eigenen Sprache:** Punkte und feine Linien wie auf dem Arealplan, selbst gezeichnet. Keine Diagramm-Bibliothek, keine Kästen, keine neuen Farben.
2. **Vier Zahlen mit Vergleich:** neben jeder Zahl sechs kleine Säulen (der Monat und die fünf davor), darunter der Wert des Vormonats. Kein Urteil in Farbe, kein Pfeil.
3. **Verlauf als Notenblatt:** oben die offene Arbeit als Linie (Stand am Abend, überfällig gepunktet in Flieder, Vormonat als feine Linie), darunter «Neu» als Ringe und «Erledigt» als Punkte. Wochenenden sind hinterlegt, «heute» ist markiert. Ablesen mit Maus, Finger oder Pfeiltasten; die Werte stehen in einer festen Zeile, nichts schwebt.
4. **Takt der wiederkehrenden Arbeit:** pro Arbeit ein Band mit einem Punkt je Tag, Durchgänge voll, Mängel in der Gefahrenfarbe. Ein Soll wird nicht gezeigt: vergangene Fälligkeiten lassen sich nicht sauber nachrechnen.
5. **Meldungen:** Balken pro Gebäude wachsen von links; ab zwei Arten ein Streifen «nach Art».
6. **Zähler:** Verbrauch der letzten Monate als Säulen, sobald Werte da sind.
7. **Bewegung:** jede Zeichnung baut sich einmal auf, von links nach rechts, und steht dann still. Zahlen zählen vom alten zum neuen Wert, beim Monatswechsel bleibt der alte Stand stehen, bis der neue da ist. Der Punkt bei «heute» pulsiert ruhig, sonst bewegt sich nichts von selbst. «Bewegung reduzieren» schaltet alles ab (ADR 0032).
8. **Gleiche Rechnung:** der Verlauf rechnet wie der Stand am Monatsende; der letzte Tag der Linie ist die Zahl «offen». Weiterhin keine Zahlen pro Person.

## Folgen

- `monthReport` liefert zusätzlich `days`, die Durchgangstage pro Plan und die Meldungen nach Art; `monthTrend` die Monate davor.
- Der Monatsrapport als Dokument bleibt unverändert.
