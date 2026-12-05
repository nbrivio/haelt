# ADR 0038: Pflichten als Vorlagen und Reinigungsnachweis per QR

Datum: 05.12.2026 · Status: angenommen

## Anlass

Zwei Erweiterungen, die auf dem Bestehenden aufbauen und dem «Belegen» dienen: Der Hauswart soll nicht bei null anfangen, wenn es um Kontrollen geht, für die er im Ernstfall geradestehen muss. Und das Kontrollblatt an der WC-Tür soll nicht mehr auf Papier geführt werden.

## Entscheid

### Pflichten

1. **Dritte Ansicht in «Wiederkehrend»:** Liste · Jahresplan · Pflichten. Kein neuer Bereich.
2. **Zwölf Vorlagen in vier Gruppen** (Spielplatz, Brandschutz, Wasser, Sporthalle), je mit einem Satz wozu, wer es macht (selbst oder Fachfirma), Rhythmus und Grundlage. Die Seite zeigt, was auf diesem Areal eingerichtet ist und was fehlt; «Einrichten» öffnet das Formular vorgefüllt.
3. **Vorschläge, keine Rechtsauskunft:** Rhythmus und Punkte sind änderbar; massgebend bleiben Norm, Hersteller und Fachstelle. Das steht auf der Seite und im Formular.
4. **Erkennen am Namen:** eine Vorlage gilt als eingerichtet, wenn eine laufende Arbeit ihren Namen trägt (auch mit Zusatz). Das braucht kein neues Feld in der Datenbank. Umbenannte Arbeit wird nicht erkannt; das führt höchstens zu «fehlt».
5. **Grundlagen (Stand 05.12.2026, vor dem Einsatz bei Kunden von einer Fachperson gegenlesen lassen):**
   - Spielplatz: SN EN 1176-7 und BFU-Fachdokumentation Spielplätze; drei Stufen (visuelle Routinekontrolle, operative Inspektion alle ein bis drei Monate, Jahreshauptinspektion). Das BFU-Kontrollblatt führt dieselben drei Arten.
   - Feuerlöscher: Sichtkontrolle durch den Betreiber vierteljährlich (kantonale Merkblätter, z. B. Uri und Schwyz); Wartung durch die Fachfirma nach Hersteller.
   - Notbeleuchtung: monatliche Funktionsprüfung und jährliche Prüfung über die volle Betriebsdauer nach EN 50172.
   - Warmwasser und Duschen: Selbstkontrolle nach TBDV für öffentlich zugängliche Duschanlagen; Sollwerte nach kantonalen Merkblättern und BAG/BLV-Empfehlungen (Boiler mindestens 60 °C, Zirkulation mindestens 55 °C, Entnahme mindestens 50 °C, Kaltwasser höchstens 25 °C); regelmässiger Wasserbezug an allen Armaturen.
   - Sporthalle: jährliche Inspektion der Geräte durch eine Fachfirma ist üblich; die Schweizer Grundlage (BFU-Fachdokumentation Sporthallen) ist noch nicht im Wortlaut geprüft.
   - Nicht aufgenommen, weil noch nicht nachgeschlagen: Leitern und Tritte, Lift, Elektrokontrolle.

### Reinigungsnachweis

1. **Derselbe QR an der Tür:** Lehrpersonen ohne Konto landen wie bisher beim Melden. Im Team führt der Code (in a—real gescannt, oder über «In a—real öffnen» auf der Meldeseite) zum Ort.
2. **Ort nach dem Scannen (`/scan/ort`):** ein grosser Knopf «Gereinigt», darunter «Etwas fehlt oder ist defekt» (geht als Meldung an die Hauswartung) und die letzten Einträge mit Zeit und Person.
3. **Gleiche Daten wie alles Wiederkehrende:** der Nachweis ist eine wiederkehrende Arbeit der Art «Reinigung» mit drei Punkten; ein Tipp bestätigt alle. Damit steht er ohne Zusatz im Bericht (Taktband), im Detail und im Export. Mehrmals am Tag ist erlaubt.
4. **Einschalten** macht die Leitung mit einem Tipp am Ort; die Arbeit heisst «Reinigung <Ort>».
5. **Recht `control.clean`:** die Rolle Reinigung darf Arbeit der Art «Reinigung» bestätigen, sonst nichts. Geprüft im Gerät und auf dem Server.

## Folgen

- Server-Bündel neu gebaut; Funktion `sync` neu ausrollen, sonst lehnt der Server Bestätigungen der Reinigung ab.
- Feuerlöscher-Sichtprüfung als Vorlage neu vierteljährlich statt monatlich (bestehende Arbeit bleibt, wie sie ist).
- Später: «zuletzt gereinigt» auch auf der Seite für Aussenstehende zeigen (braucht die Server-Funktion `melden`); Vorlagen-Schlüssel an der Arbeit speichern, damit Umbenennen nichts ausmacht.
