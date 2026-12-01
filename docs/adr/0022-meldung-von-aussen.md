# ADR 0022: Meldung von aussen (QR an der Tür)

Datum: 02.12.2026 · Status: angenommen · setzt Spec J10 um

## Anlass

Zurufe von Lehrpersonen («Beamer geht nicht») gehen verloren oder landen auf Zetteln. Jede Lehrperson, die per QR meldet, sieht a—real.

## Entscheid

- Die Leitung schaltet pro Raum oder Gebäude einen **QR-Schlüssel** ein (`locations.report_token`, 28 Zeichen) und druckt Etiketten (A4, 2 × 4, `/areal/qr`). Ausschalten macht den QR sofort ungültig.
- Öffentliche Seite `/melden?t=…`: Ort steht fest, vier Kacheln wie intern, Beschreibung, Foto freiwillig («keine Personen fotografieren»), Name freiwillig. Bei «Gefahr»: Hinweis auf Notrufnummern, die App ist kein Notfallkanal.
- Server-Funktion **`melden`** (ohne Anmeldung): Ort nur über den Schlüssel; Mengenbegrenzung 6 pro Stunde und Gerät (Prüfsumme der Adresse mit geheimem Zusatz, keine Adresse gespeichert) und 40 pro Tag und Ort; Fotos nur JPEG, PNG, WebP bis 5 MB, Dateikopf geprüft, auf dem Gerät verkleinert und ohne EXIF; Honigtopf-Feld gegen Programme.
- Die Meldung entsteht mit demselben Befehl wie intern (`issue.create`), Absender ist die Person «Von aussen» (`extern`, ohne Konto, nie aktiv). Gefahr erzeugt wie intern sofort einen kritischen Auftrag.
- Rückmeldung über einen eigenen **Status-Schlüssel**: `/melden/stand?s=…` zeigt angekommen, in Arbeit, erledigt oder geschlossen. Keine Namen, keine internen Notizen.

## Offen

Benachrichtigung der Leitung per E-Mail (eigener SMTP). Bis dahin: Eingang bei den Aufträgen und Zähler im Kopf.
