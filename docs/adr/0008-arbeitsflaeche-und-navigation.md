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
