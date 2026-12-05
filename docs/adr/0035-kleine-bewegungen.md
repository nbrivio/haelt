# ADR 0035: Kleine Bewegungen

Datum: 05.12.2026 · Status: angenommen

## Anlass

Öffnen und Schliessen (ADR 0032) und der Bericht (ADR 0034) bewegen sich ruhig. In «Offen» und auf «Start», wo am meisten getippt wird, sprang noch einiges: Zeilen rückten ruckartig nach, Zahlen wechselten hart, der Haken war ein Symbol, das aufpoppt.

## Regel

Jede Bewegung sagt, was gerade passiert ist. Wer nichts getan hat, sieht nichts sich bewegen, ausser dem Wetter von jetzt.

## Entscheid

1. **Erledigt in einem Tipp:** während der Server antwortet, dreht ein Ring an der Stelle des Hakens (die Taste ändert ihre Breite nicht). Dann füllt sich die Taste, der Haken zeichnet sich, der Titel wird von links durchgestrichen, die Zeile gleitet nach rechts weg. Rund eine halbe Sekunde, die nächste Zeile ist sofort tippbar.
2. **Nachrücken (`useFlip`):** verschwindet oder erscheint eine Zeile (erledigt, gelöscht, rückgängig, Filter), gleiten die übrigen Zeilen und Gruppentitel an ihren Platz. Ein Mechanismus für alle Fälle, gemessen an den echten Höhen.
3. **Zahlen rollen (`Roll`):** Zähler bei «Offen», «überfällig», «neu gemeldet», pro Gruppe, «Alle offen», «heute erledigt» und die Temperatur. Mehr kommt von unten, weniger von oben.
4. **Ging nicht:** die Zeile ruckt einmal kurz seitlich, die Meldung steht darunter.
5. **Auswahl ab Tablet:** die Markierung der gewählten Zeile blendet, statt zu springen. Der Titel «Offen» / «Erledigt» wechselt mit einem kurzen Schritt von unten.
6. **Wetter:** das grosse Zeichen für «jetzt» lebt leise (Sonne dreht, Wolken wiegen, Regen und Schnee fallen, Blitz flackert). Die kleinen Zeichen der Vorschau stehen still. Niederschlagspunkte und Temperaturspannen bauen sich einmal auf.
7. **Schnellzugriff:** das Zeichen hebt sich beim Überfahren um zwei Pixel, die Kachel gibt beim Tippen leicht nach.
8. **Grenzen:** kurze Wege (≤ 24 px), eine Kurve (`--ar-easing`), nichts wiederholt sich ausser Wetter und laufenden Anlässen. «Bewegung reduzieren» schaltet alles ab.

## Nachtrag 1.10: die übrigen Seiten

- **Lager:** der Bestand rollt zum neuen Wert; fällt ein Material unter das Minimum, gleitet die Zeile nach «Nachbestellen». Im Blatt rollt die Menge, die Tasten geben nach, 5 und 10 zeigen ihre Wahl.
- **Checkliste:** «In Ordnung» zeichnet den Haken; «Alles in Ordnung» setzt die Haken der Reihe nach von oben nach unten. Das Feld für den Mangel geht mit Höhe auf (`Reveal`), der Fortschritt läuft weich, die Zahl rollt. Nach dem Abschluss zeichnet sich ein grosser Haken.
- **Melden:** die gewählte Kachel bekommt einen Haken und gibt beim Tippen nach; der Hinweis bei «Gefahr» geht mit Höhe auf; «Meldung erfasst» mit gezeichnetem Haken.
- **Anlässe und Inventar:** Löschen, Rückgängig, Suche und Filter lassen die Zeilen nachrücken.

## Nachtrag 1.11: Wiederkehrend, Areal, Scannen, Meldung von aussen

- **Wiederkehrend:** Liste und Jahresplan schalten mit der gleitenden Markierung um; der Jahresplan baut sich einmal von links nach rechts auf, die Säulen «Einsatz pro Monat» wachsen.
- **Areal:** die gewählte Karte wird mit einem Ring markiert statt mit einem dickeren Rahmen, damit die Karten ihre Höhe behalten.
- **Zustand im Inventar:** die gewählte Kachel bekommt denselben Haken wie beim Melden.
- **Scannen:** eine Suchlinie läuft im Rahmen, solange gelesen wird.
- **Meldung von aussen:** Kacheln und Hinweis wie intern, Ring in der Taste beim Senden, «Danke» mit gezeichnetem Haken. Der Stand füllt den Weg Abschnitt für Abschnitt bis zum heutigen Schritt.

## Folgen

- Bausteine in `apps/web/src/components/motion.tsx`: `Tick`, `Ring`, `Roll`, `Reveal`, `useFlip`.
- `ar-leave` schrumpft die Zeile nicht mehr selbst; das Nachrücken macht `useFlip`. Listen mit wegleitenden Zeilen brauchen darum den Ref und `data-flip` pro Zeile.
