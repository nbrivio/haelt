# a—real — Brand Identity & Product Design System

**Version 1.0.0 · 24. November 2026**  
**Status:** Implementierungsbasis / Creative Direction, noch keine rechtlich geprüfte oder typografisch abschliessend freigegebene Marke.  
**Brand idea:** Good work makes good places.  
**Product promise:** Dein ganzes Areal. Ein System.

Dieses Dokument ist die Single Source of Truth für Website, Web-App, PWA, native App, Kommunikation, Rapporte, Signaletik und weitere Anwendungen. Es ist zusammen mit den SVG-Dateien und Design Tokens im Brand Kit zu verwenden. Keine neuen visuellen Stilrichtungen ohne explizite Entscheidung einführen.

## 1. Brand Strategy

### 1.1 Name

- Visuelle Schreibweise: **a—real** (kleingeschrieben, Gedankenstrich U+2014 ohne Leerzeichen).
- Aussprache: «Areal».
- Technische Schreibweise: `a-real` (Dateinamen, URLs, package names, Slugs); `areal` nur wenn Bindestriche technisch nicht zulässig sind.
- Bedeutung: Areal = physische Umgebung; real = echte Menschen, echte Räume, echte Werkzeuge, echte Arbeit. Der Strich ist die Verbindung zwischen realer und digitaler Welt.
- Kein ® oder ™ ohne bewusste rechtliche Entscheidung. Marken- und Domainverfügbarkeit sind vor dem öffentlichen Launch zu prüfen.

### 1.2 Purpose, Vision, Mission

| Ebene | Definition |
|---|---|
| Purpose | Gute Arbeit schafft gute Orte. |
| Vision | Die Zukunft der Arbeit an realen Orten menschenzentriert gestalten. |
| Mission | Hauswartungs- und Unterhaltsteams mit einem intelligenten, gemeinsamen System unterstützen, damit sie ihre Anlagen sicher, gepflegt und funktionsfähig halten können. |
| Positionierung | Der digitale Helfer für die Menschen, die unsere Areale am Laufen halten. |
| Brand essence | Real work. Real places. |
| Brand idea | Good work makes good places. |
| Produktversprechen | Dein ganzes Areal. Ein System. |
| Descriptor DE | Das System für Schule und Areal. |
| Descriptor EN | The system for real places. |

Wir verkaufen keine Technologie als Selbstzweck. Wir verkaufen Übersicht, Verlässlichkeit, Zeit für das Handwerk und eine bessere Zusammenarbeit. AI ist Werkzeug im Hintergrund. Die Entscheidung und Verantwortung bleiben beim Menschen.

### 1.3 Zielgruppe und Produktkontext

Start in der Schweiz: Hauswarte, Fachpersonen Betriebsunterhalt und ihre Teams (typischerweise 2–8 Mitarbeitende), insbesondere an Primarschulen. Schulleitungen, Lehrpersonen und Gemeinden sind weitere Stakeholder. Später erweiterbar auf Sportanlagen, öffentliche Gebäude und andere Areale.

Das Produkt soll die Anlage digital abbilden und die Arbeit räumlich sowie zeitlich organisieren. Zielbild: Digital Twin als gemeinsames, gepflegtes Modell von Areal, Gebäuden, Räumen, Zonen, Geräten, Werkzeugen und zugeordneten Arbeiten; kein Anspruch auf eine bereits vollständig implementierte 3D-/IoT-Plattform.

Produktdomänen: Arealübersicht, Gebäude/Räume, Aufträge/Pendenzen, Tickets/Meldungen der Lehrpersonen, Rundgänge, Wartung/Instandhaltung, Spielplatz- und Gerätekontrollen, Reinigung, Grünpflege, Inventar, Team, Stundenrapporte und Berichts-/Exportfunktionen. AI-Unterstützung nach Produktreife: strukturierte Erfassung, Zusammenfassungen, Vorschläge für Planung oder Dokumentation. Keine unbestätigten AI-Entscheidungen bei sicherheitsrelevanten Kontrollen.

### 1.4 Brand Personality

- Bold: grosse, präzise Aussagen statt lauter Effekte.
- Human: Mitarbeitende und ihre Arbeit stehen im Zentrum.
- Utilitarian: funktional, nachvollziehbar, präzise.
- Optimistic: Zukunft als Chance für gute Arbeit.
- Grounded: nah an realen Orten und tatsächlichen Aufgaben.

Nicht: generische AI-SaaS-Ästhetik, futuristische Roboter, Maskottchen, Werkzeug-Technologie-Hybride, künstliche 3D-Objekte, Neon-Verläufe, Glassmorphism, rein dekorative Dashboards.

## 2. Logo system

### 2.1 Wortmarke

Die primäre Marke ist die kleingeschriebene Wortmarke `a—real`. Ruhige, zeitgenössische Grotesk; klare Proportionen; horizontaler Strich als eigener Vektor. Die ausgelieferte Wortmarke wurde anhand der letzten Designstudie neu aufgebaut, mit Inter Display Bold als verfügbarer Annäherung. Die Zeichen sind in Pfade umgewandelt. Sie benötigt keine Font-Installation und wird **nicht** durch normalen Text nachgebaut.

| Variante | Datei | Verwendung |
|---|---|---|
| Primär | `logos/wordmark-ground.svg` | Heller Hintergrund: Concrete, Growth, Open Sky, Weiss |
| Invers | `logos/wordmark-concrete.svg` | Ground / dunkler Hintergrund |
| Akzent | `logos/wordmark-growth.svg` | Ground, ausgewählte Kampagnenflächen |
| Schwarz/Weiss | `logos/wordmark-black.svg`, `logos/wordmark-white.svg` | 1-farbige Produktion / Sonderfälle |

Alle fünf Varianten sind zusätzlich als transparente PNG-Dateien (2400 px Breite) vorhanden. Vektor-SVG ist der Master; für Print bei Bedarf in der Druckvorstufe in das benötigte Format konvertieren.

### 2.2 Bildmarke: The Groundplan Mark

Eigenständige, aus der bisherigen Grundriss-Studie abgeleitete Form: orthogonale Gebäudekante, Stufe als Übergang und konkaver Viertelkreis als erschlossener Freiraum. Der Viertelkreis verbindet die geometrische Gebäudestruktur mit dem menschlich genutzten Ort. Das Signet ist eine neue Vektorausarbeitung, keine automatische Kopie der Rastervorlage und kein tatsächlicher Gebäudegrundriss.

- Master: `logos/mark-ground.svg`; geometrisches Ausgangsraster 96 × 96 Einheiten, SVG mit 2 Einheiten Exportabstand.
- Farbvarianten: Ground, Growth, Concrete, Black, White; jeweils SVG und PNG (1024 px).
- Outline-Variante: `logos/mark-outline.svg` (für Grafiksystem, nicht als Standard-App-Icon).
- Horizontale Kombination: `logos/lockup-*.svg` (Signet links, Wortmarke rechts). Nutze die mitgelieferte Kombination, ändere Abstände nicht per Hand.
- Primär im Web-Header: Wortmarke allein; Signet besonders für App-Icon, Favicon, kompakte Navigation, Inventaretiketten und grafische Anwendungen.

### 2.3 Schutzraum und Mindestgrösse

Der Export enthält nur einen kleinen technischen Rand. Gestalterischer Schutzraum muss im Layout ergänzt werden: rundum mindestens 0.25 × sichtbare Logohöhe; im Zweifel mehr. Wortmarke ab 88 px Breite digital bzw. 23 mm im Druck als Richtwert, bei kleinerer Darstellung das Signet einsetzen. Signet ab 24 px bevorzugt, 16 px nur als Favicon nach Sichtprüfung. Bei Stickerei, Gravur oder Kleinstdruck Materialtest durchführen.

Nicht strecken, drehen, einfärben ausserhalb der freigegebenen Varianten, verzieren, schattieren, in andere Schriften setzen oder den Strich abkürzen. Signet und Wortmarke niemals mit unleserlichem Hintergrundkontrast platzieren. Auf Fotos möglichst auf einer ruhigen, kontrastreichen Fläche oder mit solidem Brand Panel.

### 2.4 App-Icon und Favicon

`app-icons/app-icon-primary.svg`: Growth-Signet auf Ground. `app-icon-light.svg`: inverse Alternative. Beide mit quadratischer Full-Bleed-Fläche; Betriebssystem wendet seine eigenen Ecken an. PNGs: 1024, 512, 192, 180 und 32 px. `maskable-512.png`, `apple-touch-icon.png`, `favicon.svg` und `favicon.ico` sind ebenfalls enthalten. Keine zusätzliche Wortmarke im Icon. Safe Area: Signet innerhalb des mittleren Bereichs (ca. 53 % Kantenlänge).

## 3. Farbwelt — Modern Public Infrastructure

Die fünf folgenden HEX-Werte sind verbindlich für dieses Kit. Sie übernehmen die Palette aus der zuletzt erzeugten Designstudie und lösen die abweichenden früheren Explorationswerte ab. Keine visuelle Farbabnahme anhand von Screenshots.

| Token | Name | HEX | Rolle |
|---|---|---|---|
| `ground` | Ground | `#0B2D24` | Primärfarbe; Wortmarke, Texte, CTA, dunkle Flächen |
| `growth` | Growth | `#D7FF2E` | Wiedererkennung, aktiver Fokus, ausgewählte Kampagnen |
| `concrete` | Concrete | `#F3F1E8` | Warmer Canvas, Papier, Hintergrund |
| `sky` | Open Sky | `#C8D8E6` | Ruhige Sekundärfläche, räumliche / informative Inhalte |
| `signal` | Signal | `#F6D544` | Gezielte Markierung, kleine Akzente |

Erweiterte UI-Tokens (keine zusätzlichen Kampagnenfarben):

| Token | HEX | Rolle |
|---|---|---|
| `white` | `#FFFFFF` | Karten, Formulare |
| `ink` | `#17251F` | Neutrale dunkle Textalternative |
| `muted` | `#50645A` | Sekundärtext |
| `border` | `#CDD5CE` | Dekorative Trennlinien; nicht allein für wesentliche Eingabegrenzen |
| `growthTint` | `#EEF8CB` | Sanfte Auswahlfläche im Produkt |
| `success` | `#246B47` | Erfolg / erledigt |
| `warning` | `#875500` | Warnung / Handlungsbedarf |
| `danger` | `#A22D32` | Fehler / kritisch |
| `info` | `#245C82` | Information / Fokus im hellen Theme |

Ground gegen Growth: 12.88:1; gegen Concrete: 13.11:1; gegen Open Sky: 10.19:1; gegen Signal: 10.26:1; gegen Weiss: 14.84:1. Muted auf Concrete: 5.60:1. Diese berechneten Kombinationen erfüllen WCAG-AA-Textkontrast; eine vollständige Accessibility-Prüfung aller UI-Zustände steht noch aus. Growth, Sky und Signal sind als Hintergrundfarben mit Ground-Text gedacht, nicht als Text auf Concrete/Weiss. Status immer zusätzlich über Text/Icon kommunizieren. Wesentliche Control-Rahmen/Fokusindikatoren separat auf mindestens 3:1 prüfen.

**Marketing:** 1 dominante Fläche + Ground/Concrete als Gegenfarbe + höchstens 1 Akzent. Growth darf grossflächig erscheinen.  
**Produkt:** überwiegend Concrete/Weiss; Ground für primäre Aktionen und Text, GrowthTint für Auswahl. Growth gezielt für aktiven Zustand; Signal nicht für jede Meldung. Keine Verläufe und keine zufälligen individuellen Farben pro Feature.

Source of truth für Implementierung: `tokens/design-tokens.json` und `tokens/brand.css`.

## 4. Typografie

### 4.1 Zielsystem (lizenzpflichtige Schrift)

| Rolle | Schrift | Gewicht / Einsatz |
|---|---|---|
| Display | GT America Condensed | Bold 700; Kampagnen, grosse Headlines |
| Standard | GT America Standard | Regular 400, Medium 500, Semibold 600, Bold 700; Produkt, Website, Text |
| Technical | GT America Mono | Regular 400 / Medium 500; Raumnummern, IDs, technische Daten |

Foundry: Grilli Type, <https://www.grillitype.com/typeface/gt-america>. Die in CSS verwendeten Familiennamen sind Projekt-Aliase, die bei Einbindung lizenzierter Schriftdateien entsprechend als `font-family` in `@font-face` definiert werden müssen. Die exakten verfügbaren Schnitte und Lizenzumfang mit der Foundry klären. Keine Font-Dateien im Brand Kit; GT America war bei der Erstellung nicht verfügbar.

**Produktionsfähige Zwischenlösung:** Inter für funktionale UI, Inter Display für Headlines, IBM Plex Mono oder System-Monospace für technische Angaben. Die ausgelieferten Logo-Pfade und grafischen Beispielplakate basieren auf Inter Display bzw. Inter, nicht auf GT America. Inter als separate Abhängigkeit beziehen (<https://rsms.me/inter/>); für Verwendung/Einbettung gelten die jeweiligen Font-Lizenzen. Keine Fremdschrift-Dateien aus diesem Kit extrahieren. Bei späterem Wechsel zu GT America die UI-Metriken testen und die feststehende Wortmarke nicht automatisch ändern.

### 4.2 Type Scale (Web / App)

| Token | px | Line height | Weight | Tracking |
|---|---:|---:|---:|---:|
| Display | 64 | 1.00 | 700 | −0.04em |
| H1 | 36 | 1.10 | 700 | −0.03em |
| H2 | 28 | 1.15 | 700 | −0.025em |
| H3 | 22 | 1.25 | 600 | −0.015em |
| Body | 16 | 1.50 | 400 | 0 |
| Label | 14 | 1.40 | 500 | 0 |
| Caption | 12 | 1.40 | 400 | 0 |
| Mono | 13 | 1.40 | 400 | 0 |

- Marketing: Display responsiv, z. B. `clamp(2.5rem, 6vw, 5.5rem)`. Headlines bewusst umbrechen, nicht horizontal verzerren. Kurze, kraftvolle Sätze.
- App: Haupttitel mobil 28–32 px, Body mindestens 16 px für relevante Inhalte, keine riesigen Marketing-Headlines im Arbeitsmodus. Caption nie für kritische Information.
- Zahlen: `font-variant-numeric: tabular-nums` bei Rapporten, Zeit, Tabellen. Monospace für kurze IDs (`A.01`, `INV-0042`), nicht für lange Texte.
- Schriftsprache: Satzschreibung; Schweizer Hochdeutsch mit ss statt ß. Umlaute korrekt. Grossbuchstaben für kleine Labels sparsam, nicht für lange Absätze.

## 5. Graphic System — Areal Forms / The Groundplan

Die Formensprache ist aus räumlichen Strukturen abgeleitet, nicht aus Technologie-Symbolik. Architektur, Wege, Bodenmarkierungen und Freiflächen sind der Ursprung. Die Elemente werden aus einem einheitlichen Raster kombiniert. Sie sind weder zusätzliche Logos noch eigenständige Feature-Icons.

| Asset | Bedeutung | Nutzung |
|---|---|---|
| `01-footprint` | Gebäude und Freiraum | Brand Shape, Kapitelauftakt |
| `02-corner` | Innen-/Aussenraum, Erschliessung | Rahmen, Fotomasken |
| `03-steps` | Verbindung, Fortschritt | Bewegung, Kapiteltrennung |
| `04-junction` | Treffpunkt, Kreuzung | räumlicher Knoten, Team |
| `05-court` | Sport-/Pausenfläche | Pattern, Arealbezug |
| `06-route` | Rundgang, Weg | Hero-Grafik, Motion |
| `07-zone` | räumliche Organisation | Pattern, Kapitelgrafik |
| `08-dash` | der Verbindungsstrich | visuelle Pause, Markierung |

Jede Grundform liegt in Ground, Growth und Concrete als einzelnes SVG vor (`shapes/01-footprint-ground.svg` usw.). Dazu `hero-line-*`, `pattern-tile-*`, `groundplan-mask.svg` und `site-plan-example.svg`. Raster der Grundformen: 128 × 128, Linienbreite 8, quadratische Enden, orthogonale Kanten, gezielte Viertelkreise. Hero-Linie: 640 × 480, 32 px Strichstärke. Formen immer proportional skalieren. Hero-Linie darf an Layoutkanten auslaufen, nicht zufällig abgeschnitten werden. Pattern über SVG- oder CSS-Tiling verwenden. Masken sind SVG-Alpha-Masken, keine Fotodateien. Beispielsweise `mask-image: url('/brand/shapes/groundplan-mask.svg'); mask-size: contain; mask-repeat: no-repeat;`.

Kompositionsregel: Text hat Priorität. Ein Brand Shape kann eine Fläche begrenzen oder eine Bildkante definieren. Nicht alle acht Formen gleichzeitig einsetzen. In der App nur dezente Brand Shapes auf Onboarding, Empty States und ausgewählten Karten, nicht hinter Arbeitslisten, Messwerten oder Warnungen.

### 5.1 Hyperlocal Branding

Jedes Areal kann eine eigene lokale Ausprägung erhalten. Masterlogo bleibt unverändert. Standortname in Standardschrift, klar durch Abstand oder dünne Linie getrennt. Optional ein standortspezifisches Pattern aus einem überprüften Grundriss ableiten. Der Beispielplan ist **illustrativ und nicht die Schulanlage Roggwil**. Keine erfundenen realen Gebäudestrukturen, keine unfreigegebenen sicherheitsrelevanten Pläne öffentlich verwenden.

Lockup-Text: `a—real | Schulanlage [Name]`. Der Name der Schulanlage ist keine Kundenreferenz, solange keine Kundenbeziehung besteht. Nutzungsrechte, Datenschutz und Freigabe vor Veröffentlichung prüfen.

## 6. Iconography

40 eigenständige Funktionsicons, als einzelne SVG-Dateien und als `icons/sprite.svg`. 24 × 24 ViewBox, Strichstärke 1.8, abgerundete Enden und Verbindungen, klarer Outline-Stil. `stroke="currentColor"` ermöglicht Einfärbung beim Inline-SVG oder Sprite. Bei extern eingebundenem `<img>` wird CSS `color` nicht automatisch vererbt; dafür Inline-SVG, `<use>` oder CSS-Maske einsetzen. Kein Wechsel zu Emoji-Icons, Duotone oder gefüllten Standard-Icons im selben Kontext. Alle Icons sind eigens gezeichnete, funktionale Entwürfe, nicht aus einer externen Iconbibliothek kopierte Dateien.

| App-Bereich | Icon-Datei (ohne `.svg`) |
|---|---|
| Übersicht | `overview` |
| Areal / Digital Twin | `areal` |
| Gebäude | `building` |
| Räume | `room` |
| Planung / Kalender | `calendar` |
| Zeit / Stundenrapport | `clock` |
| Aufträge / Pendenzen | `work-order` |
| Checklisten | `checklist` |
| Instandhaltung | `maintenance` |
| Sicherheitskontrolle | `inspection` |
| Spielplatz | `playground` |
| Inventar | `inventory` |
| Geräte / Werkzeuge | `equipment` |
| Schlüssel | `key` |
| Aussenanlagen / Grünpflege | `grounds` |
| Reinigung | `cleaning` |
| Rundgänge | `rounds` |
| Meldungen / Tickets | `message` |
| Warnung | `alert` |
| Benachrichtigung | `notification` |
| Team | `users` |
| Profil | `user` |
| Rapporte | `report` |
| Export | `export` |
| Foto | `camera` |
| QR-Code | `qr` |
| Standort | `pin` |
| Suche | `search` |
| Einstellungen | `settings` |
| Bestätigen / Erledigt | `check` |
| Hinzufügen | `plus` |
| Schliessen | `close` |
| Weiter | `arrow-right` |
| Detailnavigation | `chevron-right` |
| Menü | `menu` |
| Weitere Aktionen | `more` |
| Filter | `filter` |
| Bearbeiten | `edit` |
| Offline | `offline` |
| Synchronisieren | `sync` |

Standard 24 px, sekundär 20 px. Interaktives Ziel bevorzugt 48 × 48 px, mindestens 44 × 44 als a—real interne Designregel. Beschriftung für Hauptnavigation und nicht selbsterklärende Aktionen. Dekorative Icons `aria-hidden="true"`; Icon-Buttons erhalten einen zugänglichen Namen. Keine Statusinformation ausschliesslich über Farbe.

Beispiel Sprite:

```html
<button aria-label="Rapport exportieren" class="ar-icon-button">
  <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
    <use href="/brand/icons/sprite.svg#icon-export"></use>
  </svg>
</button>
```

## 7. Photography — Real People, Real Places

Die Bildwelt muss dokumentarisch sein. Nur echte Fotos, mit geklärten Nutzungsrechten und Einwilligungen, für veröffentlichte Kommunikation. Keine KI-generierten Personen, simulierten Arbeitssituationen, generierten Schulen als vermeintliche Referenzen oder künstlichen Hammer-/Tablet-Hybride. Die bisherigen AI-Brand-Boards waren reine Designexplorationen und sind nicht als reale Reportage oder Kundenreferenz verwendbar. Deshalb enthält dieses Kit bewusst keine generierten Fotos und keine fremden Foto-Dateien.

### Shooting-Brief

- Reale Mitarbeitende in ihrer eigenen Arbeitskleidung, bei tatsächlicher Tätigkeit; Situationen nicht künstlich dramatisieren.
- Augenhöhe, unterschiedliche Distanzen: Übersicht der Anlage, mittlere Arbeitssituation, Detail der Hände und Materialien. Natürliches Licht, dezente Farbkorrektur, keine künstliche Perfektion.
- Bildfamilien: Areal am frühen Morgen; Rundgang; Turnhallenreinigung; Wartung; Spielplatzkontrolle; Werkstatt/Inventar; Zusammenarbeit; leere, fertig gepflegte Räume; Jahreszeiten; Dokumentation mit echten Geräten.
- Nicht nur heroische Männerporträts: unterschiedliche Menschen und Tätigkeiten sichtbar machen, Reinigungsarbeit und unsichtbare Arbeit gleichwertig behandeln.
- Keine erkennbaren Kinder ohne notwendige Einwilligung; keine sensiblen Daten, Schlüsselnummern, Zugangsdetails, unfreigegebene Arealpläne oder Bildschirmdaten offenlegen.
- Masterfotos in hoher Auflösung; Ausschnitte 4:5, 3:2, 16:9 und 9:16 mit ausreichendem negativen Raum. Nicht mit übermässigen Brand-Flächen überdecken.

## 8. Verbal Identity

### 8.1 Message hierarchy

| Ebene | Verbindliche / empfohlene Aussage |
|---|---|
| Brand idea EN | Good work makes good places. |
| Purpose DE | Gute Arbeit schafft gute Orte. |
| Descriptor DE | Das System für Schule und Areal. |
| Produktversprechen | Dein ganzes Areal. Ein System. |
| Brand manifesto | Die Schule funktioniert, weil ihr sie möglich macht. |
| Kampagne Schule | Die Schule beginnt vor der Schule. |
| Kampagne Übersicht | Du kennst jeden Winkel. Jetzt auch dein System. |
| Produkt | Vom Rundgang bis zum Rapport. |
| Arbeit | Mehr Zeit für das, was zählt. |

English für ausgewählte Brand Headlines, Deutsch für primäre Produktkommunikation in der Schweiz. Keine unverständlichen englischen Marketingbegriffe im UI. «Du» als Default im Produkt, «ihr» für Teams; in Kommunikation mit Gemeinde/Behörden je nach Kontext «Sie». Immer ein Nutzen pro Aussage. Keine unbelegten Versprechen zu Zeiteinsparungen oder Fehlerfreiheit.

### 8.2 Sprachregeln und Beispiele

| Vermeiden | Stattdessen |
|---|---|
| AI-powered facility orchestration | Dein Areal. Alles im Blick. |
| Ticket successfully resolved | Meldung erledigt. |
| Asset management | Inventar |
| Submit inspection workflow | Kontrolle abschliessen |
| AI automatically ensures compliance | Vorschlag prüfen und bestätigen. |
| Fehler! Invalid data. | Das Datum fehlt. Ergänze es, um fortzufahren. |
| 0 items | Keine offenen Aufträge. |

AI-Funktionen immer über den konkreten Nutzen beschreiben (z. B. «Rapport vorschlagen», «Meldung zusammenfassen»). Als Vorschlag kennzeichnen, vor Übernahme bearbeitbar machen, keine sicherheitsrelevante Kontrolle ohne menschliche Bestätigung abschliessen. Keine personalisierte Leistungsbewertung als implizites Ziel der Zeiterfassung.

### 8.3 Manifest

Die Schule funktioniert, weil ihr sie möglich macht. Noch bevor der Unterricht beginnt, werden Räume vorbereitet, Anlagen kontrolliert und kleine Probleme gelöst, bevor sie grosse werden. Diese Arbeit verdient gute Werkzeuge. a—real bringt das ganze Areal und seine Aufgaben in ein gemeinsames System. Damit mehr Zeit für das bleibt, was ihr am besten könnt: gute Arbeit an echten Orten.

## 9. App Design System

### 9.1 Prinzipien

1. Work first: Startseite zeigt relevante nächste Aufgaben und Arealstatus, nicht primär dekorative KPIs.
2. Spatial context: Jedes Objekt und jeder Auftrag ist dort, wo er hingehört (Areal → Gebäude → Raum/Zone → Objekt). Kontext bleibt beim Wechsel in Detail-/Bearbeitungsansichten erhalten.
3. Fast capture: Meldung, Foto, Zeit und Kontrolle mit wenigen Schritten; grosse berührbare Elemente, klare Bestätigung.
4. Trust: offene/erledigte/überfällige Zustände, letzte Aktualisierung, Zuständigkeit und Nachweis sichtbar.
5. Resilient: gute Lesbarkeit im Freien, mobile Nutzung, niedrige Bandbreite, verständlicher Offline-/Sync-Zustand wenn implementiert. Keine nicht gebauten Funktionen als verfügbar darstellen.

### 9.2 Raster / Layout

- 4-px-Basisraster: 4, 8, 12, 16, 20, 24, 32, 40, 48 px. Interaktive Hauptflächen bevorzugt 48 px hoch. Desktop 12-spaltiges Layout; Tablet 8, Mobil 4; 16 px mobile Seitenabstände, 24–32 px Tablet/Desktop.
- Breakpoints: 480 / 768 / 1024 / 1280 px. Mobile zuerst; echte Inhalte und lange Labels testen. Desktop: permanente Seitenleiste; Tablet: adaptive Seitenleiste; Mobil: wenige Hauptbereiche im Tab Bar, weitere Module über klar benannte Übersicht. Konkrete Informationsarchitektur mit Nutzern validieren.
- Vorschlag mobile Hauptnavigation: Übersicht, Areal, Aufträge, Meldungen, Mehr (Team, Rapporte, Einstellungen etc.). Kontextuelle Aktionen über Objektdetail; keine doppelten Menüpfade ohne Nutzen.
- Border radius: 4 px klein, 8 px Standard, 12 px grosse Karten; Pill nur für Chips/Status. Flache Oberflächen, klare Trennung; keine ständig gerundeten Bento-Kacheln um jeden Inhalt. Marketing darf expressiver sein als die App.
- Primäre Buttons: Ground-Hintergrund, Concrete-Text; ausgewählte/aktive Flächen: GrowthTint und Ground. Sekundär: ruhige Outline. Destruktiv: Danger mit explizitem Label, Bestätigung bei irreversiblen Aktionen.
- Karten: weisse Fläche auf Concrete, dezente Border, 16–24 px Padding, klare Überschrift und höchstens eine dominante Aktion. Tabellen: klare Kopfzeile, lesbare Zeilen, tabellarische Zahlen, mobil als strukturierte Liste statt horizontaler Textminiatur.

### 9.3 Areal/Digital Twin

Arealplan: ruhige, massstäbliche Darstellung vorhandener Daten, klar unterscheidbare Gebäudeflächen, Aussenbereiche und Geräte. Planmarkierungen mit Labels und Symbolen; Warnungen zusätzlich textualisieren. Bei dichten Karten gruppieren, filtern und hineinzoomen. Jede Aufgabe zeigt Ort und Referenz (z. B. `A.01 · Turnhalle`), Verantwortlichkeit und Zustand. Kein dekoratives Branding darf tatsächliche Geometrie oder Sicherheitshinweise überdecken. Echte digitale Zwillinge mit realen Geometrien, Daten und Rollen verknüpfen; keine Beispieldaten als Bestand ausgeben.

### 9.4 Komponenten

| Komponente | Designregel |
|---|---|
| App Header | Wortmarke, aktives Areal, Profil/Benachrichtigung; klare Kontextanzeige |
| Task List | Titel, Ort, Fälligkeit, verantwortliche Person, Status; primäre Schnellaktion |
| Status Chip | Text + Icon, semantische Farbe; keine reine Farbmarkierung |
| Inspection | eindeutige Prüfpunkte, Ergebnis, Bemerkung/Foto, Abschlussbestätigung; offene Prüfpunkte sichtbar |
| Ticket | Meldung, Ort, Ersteller, Zeit, Status, Zuständigkeit; Verlauf nachvollziehbar |
| Inventar | Objektname, Inventar-ID, Zustand, Ort, ggf. Foto/QR; echte QR-Codes generieren und testen |
| Zeitrapport | Datum, Tätigkeit, Dauer, Zuordnung, Speichern/Export; Korrektur möglich |
| Empty State | kurze kontextbezogene Aussage, ggf. 1 Brand Form und nächste Aktion |
| Offline / Sync | verständliche Information über lokalen Stand; keine falsche Erfolgsmeldung |
| AI Assistant | konkrete unterstützende Aktion, Vorschau, Korrektur, Bestätigung; keine generische AI-Blase in jedem Screen |

### 9.5 Interaction, Motion, Accessibility

Dauer: 120 ms für Feedback, 200 ms für normale Übergänge, 320 ms für grössere Layoutwechsel. Easing: `cubic-bezier(0.2, 0, 0, 1)`. Brand Motion: Grundrisssegmente verbinden, Wege werden sichtbar, Flächen erschliessen sich. Produkt: dezentes Feedback, keine blockierende Dekoranimation. `prefers-reduced-motion` respektieren.

Ziel WCAG 2.2 AA für Web-App: Tastatur, sichtbarer Fokus, Screenreader-Namen, Kontrast, Zoom/Textvergrösserung, Fehlerhinweise, Touch-Ziele. Kontrastwerte der zentralen Farbkombinationen sind berechnet; tatsächliche App muss separat geprüft werden. Light Theme zuerst; Dark Theme als Token-Alternative, erst nach Tests als Produktfeature freigeben. Keine Daten allein über Lage oder Farbe kommunizieren.

### 9.6 Implementation

Die Datei `tokens/brand.css` enthält CSS Custom Properties, Light/Dark-Semantik, Type Scale, Abstände, Radien, Fokus und Reduced Motion. `tokens/design-tokens.json` ist maschinenlesbar. Keine zufälligen Inline-Farben, keine AI-generierten Logos verwenden. Die Datei `asset-index.json` listet Kernassets und Icon-Pfade.

Einbindungsvorschlag (Assets in das statische Verzeichnis der App kopieren):

```html
<link rel="stylesheet" href="/brand/tokens/brand.css">
<link rel="icon" href="/brand/app-icons/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/brand/app-icons/apple-touch-icon.png">
<img src="/brand/logos/wordmark-ground.svg" alt="a—real" width="112">
```

```css
body {
  margin: 0;
  font-family: var(--ar-font-body);
  font-size: var(--ar-body-size);
  line-height: var(--ar-body-leading);
  background: var(--ar-ui-canvas);
  color: var(--ar-ui-text);
}
.ar-card {
  background: var(--ar-ui-surface);
  border: 1px solid var(--ar-ui-border);
  border-radius: var(--ar-radius-md);
  padding: var(--ar-space-4);
}
.ar-button-primary {
  min-height: var(--ar-target);
  padding: 0 var(--ar-space-4);
  background: var(--ar-ui-primary);
  color: var(--ar-ui-on-primary);
  font: inherit;
  font-weight: 600;
  border: 0;
  border-radius: var(--ar-radius-md);
}
.ar-icon-button {
  min-width: var(--ar-target);
  min-height: var(--ar-target);
  display: inline-grid;
  place-items: center;
  color: var(--ar-ui-text);
  background: var(--ar-ui-surface);
  border: 1px solid var(--ar-ui-text-muted);
  border-radius: var(--ar-radius-md);
}
```

PWA: `app-icons/manifest.example.webmanifest` ist eine Beispielkonfiguration. Pfade, Name, Start-URL und Scope an die tatsächliche App anpassen. Das Dark-Theme wird explizit über `data-theme="dark"` aktiviert; keine automatische Umschaltung ohne abgestimmte UX.

## 10. Brand Applications

| Touchpoint | Prinzip |
|---|---|
| Website | grosse klare Headline, ein reales Bild, ein Brand Shape, verständlicher Nutzen, Demo CTA |
| App | funktionaler, ruhiger Canvas; kleine Brand-Anker, kein Kampagnenlayout in Arbeitsansichten |
| Plakat | eine Aussage, eine Fläche, ein grosser Groundplan-Ausschnitt, Wortmarke |
| Rapport | klare Kopfzeile, Areal/Datum/Verantwortung, Inhalt und Status; Footer mit Seitenzahl; druckfreundlich |
| Inventarlabel | Signet, echte Inventar-ID, echter QR-Code, lesbare Bezeichnung; Material- und Scantest |
| Signaletik | Ground/Concrete, funktionale Typografie, eindeutige Pfeile; nie Sicherheitsnormen ersetzen |
| Arbeitskleidung | einfarbige Wortmarke oder Signet, geeignet für Stick/Transfer; keine unzulässige Veränderung von PSA |
| Social | 4:5 / 1:1 / 9:16; kurze Aussage, reales Bild oder reine Typografie, konsistente Formen |

Drei eigenständige Vektorplakate (1080 × 1350; SVG + PNG) befinden sich in `examples/`. Sie zeigen Brand Language ohne generierte Fotos. Texte in diesen SVG-Beispielen sind in Pfade umgewandelt; für neue Texte anhand der Typo- und Layoutregeln nachbauen. `previews/brand-overview.png` ist eine Übersicht der tatsächlichen Vektorassets, keine AI-Visualisierung.

## 11. Übergabe an Entwickler / AI Coding Agent

**Verbindliche Anweisung:** Verwende diese Brand Identity als Designgrundlage. Übernimm die Assets aus dem Brand Kit direkt; generiere keine Ersatzlogos. Nutze die bereitgestellten Tokens für alle UI-Elemente und die passenden SVG-Icons. Bei neuen Komponenten erweitere das System entlang seiner Regeln, statt neue Farben, Schriften oder Iconstile zu erfinden. Die App ist ein Arbeitsmittel, keine Marketingwebsite. Priorisiere Lesbarkeit, schnelle Bedienung, räumlichen Kontext und menschliche Verantwortung. Bestehende Features bleiben unverändert, ausser eine explizite Product-Anforderung verlangt eine Änderung. Echte Nutzerdaten von Beispielinhalten trennen. Keine nicht implementierten Funktionen versprechen.

### Checkliste vor Freigabe

- [ ] SVG-Originale für Logo und Signet eingebunden, korrekte Varianten verwendet.
- [ ] GT-America-Lizenzen geklärt oder Inter als bewusst gewählte produktive Alternative eingerichtet; keine unlizenzierte Schrift eingebunden.
- [ ] Alle neuen UI-Komponenten nutzen semantische Tokens und konsistente Icons.
- [ ] Mobile, Tablet, Desktop und draussen lesbare Zustände getestet.
- [ ] Tastatur, Screenreader, Kontrast, Fehler, Fokus und Touch-Ziele geprüft.
- [ ] Keine generierten Mitarbeiterfotos und keine fiktiven Kundenreferenzen.
- [ ] Reale Arealpläne und Fotos freigegeben; personenbezogene Daten geschützt.
- [ ] Namens-/Markenrecht, Domain und Signet-Ähnlichkeit vor Launch geprüft.

## 12. Asset Directory

```text
a-real-brand-kit/
  BRAND-IDENTITY.md          # dieses Dokument
  asset-index.json           # Pfad-Index
  logos/                     # Wortmarke, Mark, Lockup, Farbvarianten SVG + PNG
  app-icons/                 # PWA, App Store, Favicon, Manifest-Beispiel
  icons/                     # 40 Einzelicons + SVG-Sprite
  shapes/                    # 8 Grundformen, 3 Farbvarianten, Hero, Pattern, Masken
  tokens/                    # JSON + CSS
  examples/                  # 3 typografische Plakate SVG + PNG
  previews/                  # Brand Overview
```

## 13. Designentscheidungen und Grenzen dieser Version

- Referenz: zuletzt entwickelte a—real-Designstudie (Brand Identity, Areal Forms) und gemeinsam diskutierter Circuit-Case von The Collected Works: <https://the-brandidentity.com/project/local-feel-one-look-the-collected-works-rebrands-shuttle-firm-circuit>. Circuit ist methodische Inspiration für ein ortsbezogenes System, kein zu kopierendes Corporate Design. Weitere Referenzen: Wise / Ragged Edge und MeDirect / Base Design.
- Die Palette wurde aus der letzten Studie verbindlich gewählt; frühere Entwürfe enthielten abweichende Farbwerte. Die zusätzlichen UI-Farben, Type Scale, Abstände, Icon-Geometrien und UI-Regeln sind neue Implementierungsentscheidungen in dieser Version.
- Signet und Wortmarke wurden als neue, saubere Vektorassets erstellt; kein exakter automatischer Trace der generierten Rasterstudie. Inter Display statt GT America für die ausgelieferte Wortmarke und Beispielvisuals; finale Font-/Logoabnahme noch offen.
- Keine Font-Dateien, keine generierten Mitarbeiterfotos, keine tatsächlichen Kundendaten oder realen Grundrisse. Markenrechts-, Druck-, Produktions- und umfassende Accessibility-Tests stehen noch aus.
