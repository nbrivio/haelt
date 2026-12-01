# ADR 0021: Der Tag ohne Lücken

Datum: 02.12.2026 · Status: angenommen · Sprint «Der ganze Tag»

## Anlass

Gemessen am Tag eines Hauswarts (06:15 Öffnungsrunde bis Schliessrunde) fehlten: Runden, Winterdienst mit Nachweis, Zählerstände, wiederkehrende Arbeit, geplante Aufträge der Leitung, Fachfirmen. Jede Lücke ist ein Grund für Zettel, WhatsApp oder Excel.

## Entscheid

Kein viertes Wort. Alles hängt an Meldung, Auftrag, Kontrolle.

- **Runden** sind Kontrollen der Art «Runde» (Vorlagen Öffnungs- und Schliessrunde).
- **Der Tag hat eine Uhr.** In «Heute» stehen Kontrollen, die in der nächsten Stunde fällig oder heute schon fällig gewesen sind, vor allem anderen ausser Gefahr. Kontrollen später am Tag (Schliessrunde) stehen am Schluss. Zeit sichtbar: «heute 06:30».
- **Prüfpunkt mit Zahl** (`type: "number"`, Einheit): Zählerstände, Streumittel. Hinweis bei kleinerem Wert oder mehr als dreifachem Sprung gegenüber dem letzten Mal, nie eine Sperre (Zähler kann getauscht sein).
- **Winterdienst** ist eine Kontrolle der Art «Winterdienst» mit Nachweis: Zeit (vom Gerät), Person, jeder Punkt, Streumittel. Wetterhinweis «Glätte/Schnee» führt direkt dorthin. Nachweis der Saison als PDF (`/auswertung/winterdienst`).
- **Auftrag anlegen** (Leitung, `/auftraege/neu`): was, wo, wer, wann (auch Datum und Zeit, z. B. Elternabend), Priorität, Wiederholen.
- **Wiederholen** (täglich, wöchentlich, alle 2 Wochen, monatlich): der Nachfolger entsteht beim Abschluss, genau einmal (eindeutiger Index `repeat_of`), gleicher Ort, gleiche Person, nächster Termin in der Zukunft. Keine Lawine nach den Ferien.
- **Fachfirmen** (`/firmen`): Name, wofür, Telefon, E-Mail, zuständig für Gebäude. «Blockiert» kann «Wartet auf Firma bis …» sein; bis dahin steht der Auftrag nicht in «Heute», danach mit «nachfragen» und Anruf in einem Tipp.
- **Material beim Abschliessen**: «Was hast du gebraucht?» (freiwillig) bucht Entnahmen mit Verweis auf den Auftrag.

## Bewusst nicht

Belegungs- und Vermietungskalender (Auftrag mit Termin genügt vorerst), Schlüssel, Bestellungen bei Lieferanten.
