# ADR 0004: Amtliche Gebäudedaten im Onboarding

Datum: 24.11.2026 · Status: angenommen

## Entscheid
Beim Einrichten eines Standorts sucht die Leitung die Adresse, wählt die Gebäude auf einer Karte oder in einer Liste und vergibt eigene Namen und Codes. Pro Gebäude speichern wir die EGID aus dem Gebäude- und Wohnungsregister (GWR), die Koordinate, die amtlichen Adressen (ein Gebäude kann mehrere Eingänge haben), die Herkunft und das Abrufdatum. Die EGID ist der Schlüssel zum späteren 3D-Modell (swissBUILDINGS3D).

- Adresssuche: `api3.geo.admin.ch/rest/services/ech/SearchServer`, `type=locations`, `origins=address`, `sr=4326`. `attrs.featureId` ist `EGID_EDID`.
- Gebäude: `MapServer/identify` mit einem Envelope auf `ch.bfs.gebaeude_wohnungs_register`, GeoJSON. Einträge je Eingang werden pro EGID zusammengefasst; abgebrochene Gebäude werden nicht angeboten.
- Karte: MapLibre GL mit der swisstopo Light Base Map (Vektor). Die Grundrisse der Grundkarte tragen keine EGID; ein Tipp auf einen Grundriss wählt den Registerpunkt darin. Grundrisse und Höhen dienen nur der Darstellung und werden nicht gespeichert.
- Gebäude ohne Registereintrag (Unterstand, Pavillon) lassen sich ohne EGID übernehmen, Herkunft «von Hand».
- Die Liste ist eine gleichwertige Alternative zur Karte (Tastatur, Screenreader, kein WebGL).

## Begründung
Amtliche Geometrie mit Quellenangabe erfüllt die Vorgabe «keine erfundenen Grundrisse». Die Dienste sind ohne Schlüssel nutzbar und kostenlos im Rahmen von Fair Use.

## Grenzen und Pflichten
- Fair Use: im Schnitt rund 20 Anfragen pro Minute. Wir fragen nur auf Nutzeraktion ab (Adresse gewählt, «In diesem Ausschnitt suchen»), höchstens 600 × 600 m pro Abfrage, mit Cache. Keine Kachelung über viele Ausschnitte: solche Clients werden gesperrt.
- Quellenangabe in der Oberfläche: «Karte © swisstopo · Gebäude: BFS, GWR».
- Nutzungsbedingungen je Datensatz (geocat.ch, «Legal restrictions») vor dem produktiven Einsatz bestätigen, insbesondere kommerzielle Nutzung der Vektorkarte.
- Die Abfragen gehen direkt vom Browser an den Bund. Sie enthalten nur Adresse und Kartenausschnitt, keine Mandantendaten. Bei einer Content Security Policy müssen `api3.geo.admin.ch` und `vectortiles.geo.admin.ch` erlaubt sein.
- Der Demo-Mandant bleibt ohne EGID und ohne Koordinaten: seine Gebäude sind fiktiv.
