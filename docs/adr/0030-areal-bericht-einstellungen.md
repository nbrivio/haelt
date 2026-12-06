# ADR 0030: Areal, Bericht, Einstellungen

Datum: 02.12.2026 · Status: angenommen

## Anlass

Neutrale Durchsicht nach 1.5: «Areal» war eine Schublade (Plan, Inventar, Lager, Firmen, QR, Verwalten), Berichten hatte vier Einstiege, Einstellungen lagen verstreut, auf dem Handy verdeckte die Bühne die eigene Arbeit (Kundentest: 3D unterwegs nur Kulisse).

## Entscheid

- **Roter Faden:** Jeden Morgen in zehn Sekunden wissen, was heute zählt – und es mit einem Tipp abschliessen und belegen. Jede Funktion dient dem Wissen, dem Tun oder dem Belegen.
- **Start auf dem Handy:** Wetter und Hinweis, dann «Für dich offen», die Bühne niedriger darunter. Ab Tablet bleibt die Bühne oben.
- **Areal = Orte und Dinge:** Reiter Orte · Inventar · Lager. Orte zeigen dieselbe Bühne wie Start; der isometrische Plan entfällt. «Orte bearbeiten» für Leitung und Hauswartung.
- **Bericht** (Leitung, in der Navigation): Reiter Monat · Winterdienst · Export.
- **Einstellungen** (über das Profil): Team und Abwesenheiten, Areal verwalten, Schnellzugriff fürs Team, Firmen, Meldungen von aussen. Darstellung nur im Profil.
- **Wiederkehrend ist der Plan:** Rhythmus und nächster Termin, ohne Rot. Dringendes zeigt nur «Offen».
- **Ein Wort pro Sache:** «wiederkehrende Arbeit», «Checkliste», «Durchgang».
- **Leere Seiten und Fehler** mit Szenen in Punktoptik (Besen, Leiter, Kaffee, Schaufel, Funkloch) und klaren, freundlichen Sätzen; nicht gefundene Seiten: «Hier muss gefegt werden».

## Nachtrag 1.19: «Orte» mit dem Kopf von «Aufgaben»

«Orte» bekommt denselben dunklen Kopf wie «Aufgaben»: Name der Anlage, grosser Titel, Zeichen rechts, darunter der Umschalter und die Zahlen (Gebäude und Flächen, offene Aufträge, überfällig). Die Bühne schliesst ohne Rahmen an. Überfälliges ist bei Gebäuden und Räumen rot, wie in der Liste der Aufgaben.

Anlässe, Inventar, Lager und Firmen tragen denselben Kopf (`components/areal-kopf.tsx`), damit der Umschalter beim Wechsel an seinem Platz bleibt. Lager zeigt rechts, wie viel nachzubestellen ist.
