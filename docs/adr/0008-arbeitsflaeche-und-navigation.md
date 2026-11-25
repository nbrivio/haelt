# 0008 · Arbeitsfläche über dem Areal und Navigation nach Arbeit

Datum: 25.11.2026 · Status: angenommen

## Kontext

Audit des Stands vom 25.11.2026: Der Auftrag als wichtigster Arbeitsgegenstand hatte keinen Platz im Dock, «Meldungen» und «Melden» standen nebeneinander, die Tageszusammenfassung war auf der Nachtszene unlesbar, und die Arbeitsscreens (Auftrag abschliessen, Ort wählen) waren am wenigsten durchdacht. Geprüft wurden drei Richtungen: A Liste zuerst, B Areal als Bühne, C eine nächste Handlung.

## Entscheid

B als Bühne, A als Arbeitsfläche, C als Reihenfolge.

- Das Areal bleibt Startseite (ADR 0006). «Heute» liegt auf festen Flächen, nie direkt auf der Szene.
- «Als Nächstes» zeigt genau einen Auftrag (kritisch, überfällig, meiner, begonnen). Starten und Übernehmen gehen direkt von dort.
- Dock, immer beschriftet: Areal · Aufträge · Scannen · Suchen · Melden. Das Badge bei Aufträgen zählt, was auf mich wartet.
- Meldungen sind der «Eingang» der Aufträge (`/auftraege?f=eingang`); `/meldungen` leitet dorthin.
- Auftrag: pro Schritt eine Hauptaktion. Schritte mit Text stellen ihre eigene Frage. Kritische Aufträge zeigen «Abschliessen» nie direkt.
- Ort wählen: Suche nach Nummer oder Name, zuletzt genutzte Orte, nach Gebäude gruppiert.
- Hauptseiten haben keinen Zurück-Link; Detailseiten zeigen die echte Ebene darüber.

Die Geschäftslogik (Statusmaschine, Rechte) ist unverändert.

## Offen, mit Hauswarten zu prüfen

Handy unterwegs, Tablet in der Planung; Arbeitsbeginn vor 7 Uhr; Ortsnamen und Nummern im Alltag; geteilte Geräte; Rolle der 3D-Ansicht unterwegs.

## Nachtrag 25.11.2026, zweiter Durchgang

- Neue Repository-Operationen, die bestehende Rechte nutzen: `assessAsset` (Recht `asset.edit`, Postausgang `asset/assess`, Historie «Zustand: …») und `dismissIssue` (Recht `issue.triage`, Begründung Pflicht, Postausgang `issue/dismiss`). Statusmaschine der Aufträge unverändert.
- Datenmodell: `Issue.dismissReason` (optional, rückwärtskompatibel).
- Scannen nutzt den Leser des Browsers, sonst `jsqr` (Apache-2.0), damit Safari auf iPhone und iPad scannen kann.

## Nachtrag 25.11.2026, Version 0.9 (Hypothesen bestätigt)

Alle offenen Hypothesen wurden von Hauswarten bestätigt: Handy unterwegs, Tablet in der Planung, Arbeitsbeginn vor 7 Uhr, Orte mit Namen und Nummern, geteilte Geräte, 3D unterwegs nur Kulisse, ausserdem «Als Nächstes» (genau ein Auftrag), Triage per Kacheln und Foto-Pflicht. Folgen:

- **Handy (unter 1024 px):** eigener Kopf (Areal, Wetter, Person), darunter «Areal in 3D» als eine Zeile und dann «Heute». Auf 375×667 ist «Als Nächstes» ohne Scrollen ganz sichtbar. Das Modell öffnet im Vollbild (`/?ansicht=areal`, Zurück-Taste schliesst), ein Tipp auf einen Ort in «Heute» öffnet es mit diesem Ort.
- **Tablet (ab 768 px):** Aufträge zweispaltig, Liste links, Auftrag oder Sichtung rechts (`?id=`, `?m=`). Nach dem Sichten bleibt die Meldung stehen, «Nächste Meldung sichten» führt weiter. Die Auftragsseite ist eine Komponente (`OrderDetail`) für beide Fälle.
- **Früher Arbeitsbeginn:** Glätte- oder Schneehinweis für heute steht bis 10 Uhr direkt nach Gefahren, vor «Als Nächstes». Begrüssung ab 4 Uhr «Guten Morgen».
- **Geteilte Geräte:** ADR 0012. **Orte und Tagesende:** ADR 0013.
- Die Befehlsleiste rangiert nach Punktzahl (exakte Nummer und Rufname zuerst), Enter springt zum ersten Treffer.

## Nachtrag 26.11.2026: «Heute» als eine Leiste in fünf Zonen

Rückmeldung Product Owner: Die Leiste über dem Areal war unübersichtlich (lose Karten, nachts verschmilzt «Als Nächstes» mit der Szene, unten abgeschnitten, «<» las sich wie «zurück»). Neu ist «Heute» eine durchgehende Fläche (360 px, volle Höhe zwischen Kopf und Dock, ab 1280 px bis unten) mit eigenem Scrollbereich:

1. **Kopf:** Datum, Begrüssung, Kennzahlen als Chips; «Ausblenden» als Text statt Pfeil.
2. **Hinweisstreifen:** ein Wetterhinweis als Zeile mit Sofortmassnahme (gelb bei Gefahr oder heute, sonst hell), ein Tipp zeigt Details, «Auftrag anlegen» (Leitung) und weitere Hinweise («+2 weitere»).
3. **Gefahr bzw. «Als Nächstes»:** der einzige dunkle Block, auf heller Fläche, daher bei Tag und Nacht gleich lesbar.
4. **Listen im Einheitsformat:** Eingang (Leitung), Kontrollen fällig, Zur Prüfung, Danach für dich, Ohne Zuständigkeit, Im Team. Jede Zeile: Ortsnummer (zeigt den Ort auf dem Areal), Titel, Status, rechts Aktion («Sichten», «Starten») oder Pfeil. Abschnittstitel bleiben in der Leiste beim Scrollen stehen.
5. **Feste Fusszeile:** «Alle Aufträge» mit offenen Aufträgen und Kontrollen; die Leiste wirkt nie abgeschnitten.

Dieselben Zonen gelten auf dem Handy (ohne eigenen Scrollbereich, Kopf ohne Karte). Die Quellenangabe der Bühne steht oben rechts unter Wetter und Person.
