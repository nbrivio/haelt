# ADR 0037: Seitenplan, jede Seite hat ein Zuhause

Datum: 05.12.2026 · Status: angenommen

## Anlass

«Firmen» war nur über das Menü der Person, dann «Einstellungen», oder über den Schnellzugriff zu finden. Für eine Seite, die man braucht, wenn die Heizung steht, ist das kein Ort. So etwas darf nicht passieren.

## Regel

Jede Seite hat genau ein Zuhause, an dem man sie ohne Suche und ohne Schnellzugriff findet: die Hauptleiste, der Umschalter eines Bereichs, das Menü der Person oder ein sichtbarer Link auf der Seite, zu der sie gehört. Suche und Schnellzugriff sind Abkürzungen, kein Zuhause. Wo etwas hingehört, entscheidet die Frage «wann braucht der Hauswart das?», nicht «wer richtet es ein?».

## Entscheid

1. **Firmen** ziehen in den Bereich Areal: Orte · Anlässe · Inventar · Lager · Firmen. Areal ist damit «die Orte, die Dinge und wer dafür kommt». Die Kachel in den Einstellungen entfällt, damit es nur einen Ort gibt.
2. **Einstellungen** bleiben für das, was die Leitung selten einrichtet: Team und Abwesenheiten, Areal verwalten, Schnellzugriff, Meldungen von aussen.
3. **Umschalter am Handy** mit fünf Reitern über die ganze Breite, alle gleich breit: nichts abgeschnitten, nichts zu schieben.
4. **Seitenplan als Datei** (`apps/web/src/lib/seitenplan.ts`): jede Seite mit Titel und Zuhause. Der Test `seitenplan.test.ts` schlägt fehl, wenn eine Seite im Plan fehlt, wenn am Zuhause kein Link auf sie steht, oder wenn eine Seite des Areal-Umschalters die Hauptleiste nicht als aktiv zeigt.

## Durchsicht aller Seiten (Stand 1.13)

| Wo | Seiten |
| --- | --- |
| Hauptleiste | Start, Offen, Areal, Scannen, Bericht (Leitung), Melden |
| Umschalter Areal | Orte, Anlässe, Inventar, Lager, Firmen |
| Umschalter Bericht | Monat, Winterdienst, Export |
| Menü der Person | Einstellungen (am Handy auch Bericht) |
| Einstellungen | Team und Abwesenheiten, Areal verwalten, Schnellzugriff, Meldungen von aussen |
| Offen | Auftrag erfassen, Wiederkehrend, Auftrag, Meldung |
| Wiederkehrend | Erfassen, Detail, Checkliste durchführen |
| Inventar | Objekt, Objekt erfassen |
| Bericht | Monatsrapport, Export drucken |
| Von aussen | Anmelden, Meldung per QR mit Stand, alte Links (Umleitungen) |

## Folgen

- Eine neue Seite braucht einen Eintrag im Seitenplan, sonst bleibt der Test rot.
