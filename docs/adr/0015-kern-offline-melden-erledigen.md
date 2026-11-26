# 0015 · Kern: offline öffnen, schneller melden, in einem Zug erledigen

Datum: 26.11.2026 · Status: angenommen (Product Owner: «verbessern, ohne dass etwas dazukommt»)

## Entscheid

- **Offline:** Ein Service Worker (`public/sw.js`, ohne Bibliothek) hält die App-Hülle vor: die zwölf Hauptseiten samt Skripten, Schriften und Zeichen. Seiten kommen zuerst aus dem Netz und ohne Netz aus dem Vorrat; unveränderliche Dateien zuerst aus dem Vorrat. Router-Abfragen gehen ungefiltert durch: ohne Netz lädt der Browser die Zielseite ganz aus dem Vorrat. Angemeldet wird nur im ausgelieferten Build. Ohne Netz erscheint unter dem Kopf «Kein Netz. Du kannst weiterarbeiten, alles bleibt auf diesem Gerät.» Wetter und Karte brauchen weiterhin Netz.
- **Melden:** Ein Foto genügt, der Text ist dann freiwillig (gespeichert wird «Siehe Foto»). Unter «Ort» stehen bis zu drei Vorschläge mit einem Tipp: der Ort des zuletzt gescannten Objekts, dann zuletzt gewählte Orte.
- **Erledigen:** Wer an einem Auftrag arbeitet, sieht den Abschluss direkt (Frage, Schnellantworten «Repariert», «Ersetzt», «Gereinigt», «Kontrolliert, in Ordnung», Foto wo verlangt), ohne weiteren Tipp. Nach dem Abschluss: auf der Auftragsseite «Weiter im selben Gebäude» bzw. das Dringendste; in «Heute» rückt der nächste Eintrag im selben Gebäude nach (`nextInTour`).
- **Wörter:** Meldung, Auftrag, Kontrolle (`docs/woerter.md`).

Statusmaschine und Rechte sind unverändert: Kritische Aufträge brauchen weiterhin Foto und Prüfung durch eine zweite Person.

## Geprüft

Ohne Netz im ausgelieferten Build: Start, eine nie besuchte Seite, Wechsel über das Dock, Auftrag starten und abschliessen, Meldung erfassen.

## Grenzen

- Nach einem Update bleiben alte Dateien im Vorrat liegen (kein Aufräumen pro Version); bei Bedarf Vorratsname erhöhen.
- Der erste Besuch braucht Netz. Auf dem iPhone als App auf dem Home-Bildschirm noch nicht geprüft.
- Beim einfachen «Abschliessen» gibt es kein Foto; Fotos gehören zum Schritt «Zur Prüfung geben».
