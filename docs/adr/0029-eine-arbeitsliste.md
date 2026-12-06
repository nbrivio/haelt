# ADR 0029: Eine Arbeitsliste

Datum: 02.12.2026 · Status: angenommen

## Anlass

Mit «Start» (ADR 0028) gab es drei Listen für dieselbe Arbeit: «Für dich offen» auf Start, «Offen» und «Aufträge» (Eingang, Meine, Team, Erledigt). Für Kundinnen und Kunden ist nicht zu unterscheiden, wann sie wohin müssen. Leitlinie: kundenzentriert um jeden Preis, klare Sprache, reduzieren wo immer möglich.

## Entscheid

- **«Offen» ist die einzige Arbeitsliste.** «Aufträge» verschwindet als Tab. Oben ein Umschalter **Offen | Erledigt**.
- **Ab Tablet Liste und Detail nebeneinander:** ein Tipp öffnet rechts den Auftrag (alle Schritte), die Meldung zum Sichten, die wiederkehrende Arbeit (Erledigt oder Checkliste) oder das Nachbestellen. Auf dem Handy öffnet ein Tipp die Seite.
- **Eingang:** neue Meldungen stehen zuoberst («Neu gemeldet»), gesichtet wird rechts daneben bzw. unter `/meldungen/detail`.
- **Erledigt:** abgeschlossene Aufträge und Durchgänge nach Tag, mit Uhrzeit, Ort und Person.
- **Kopf:** «Auftrag» (Leitung) und «Wiederkehrend». Der Zähler «wartet auf dich» hängt an «Offen».
- **Filter:** Alle/Meine, Orte nur mit offener Arbeit, Gefahr. Die Planansicht auf «Offen» entfällt; das Areal zeigt «Start».
- **Navigation:** Start · Offen · Areal · Scannen, dazu Melden. Handy: Start, Offen, Melden, Scannen, Areal.
- **Schnellzugriff** (vorher «Absprünge»): Vorgabe nur, was nicht schon in der Navigation steht (Wiederkehrend, Lager, Export, Winterdienst-Nachweis).
- **Start:** «heute erledigt» als kleiner Zähler bei «Für dich offen», führt zu «Erledigt».
- Alte Links (`/auftraege`, `?f=eingang&m=`, `?id=`, `?f=erledigt`, `/meldungen`) führen an die passende Stelle.

## Bewegung und Darstellung

- Kurz und gerichtet: Zeilen treten gestaffelt ein (18 ms), Erledigtes gleitet nach rechts weg und schliesst die Lücke, der Haken springt kurz auf, die Bestätigung gleitet von unten ein, Umschalter haben eine wandernde Markierung, Knöpfe geben beim Tippen nach.
- Hell/Dunkel direkt im Profil (Hell · Dunkel · Gerät); beim Wechsel gleiten die Farben statt zu springen.
- «Bewegung reduzieren» schaltet alles ab.

## Behoben

- «Erledigt in einem Tipp» bei Aufträgen scheiterte, weil der Abschluss eine Bemerkung verlangt. Jetzt mit Bemerkung «Erledigt».

## Nachtrag 1.18: «Offen» heisst «Aufgaben»

Die Arbeitsliste heisst in Navigation, Seitentitel und allen Rückwegen «Aufgaben». Es muss nicht immer etwas offen sein, und auch kommende Arbeit gehört dazu. Der Umschalter auf der Seite bleibt «Offen | Erledigt», weil er den Zustand benennt. Die Adresse `/offen` bleibt, damit bestehende Links und Lesezeichen weiter gehen.
