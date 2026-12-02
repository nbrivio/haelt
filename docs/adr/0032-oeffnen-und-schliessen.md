# ADR 0032: Öffnen und Schliessen

Datum: 03.12.2026 · Status: angenommen

## Anlass

«Ein perfektes Areal ist auch unsere Applikation: alles geht Hand in Hand, nichts quietscht.» Kleinigkeiten fielen auf: abgeschnittene Unterlängen im Titel, ein Titel, der beim Reiterwechsel springt, Blätter, die einfach verschwinden.

## Regeln

1. **Was aufgeht, geht gleich wieder zu:** Blätter gleiten von unten herein und auf demselben Weg hinaus (240 ms rein, 170 ms raus); Esc, Tipp daneben und «Schliessen» nehmen denselben Weg. Der Hintergrund scrollt nicht mit, solange ein Blatt offen ist.
2. **Aufklappen mit Höhe:** Hinweise und Details wachsen auf ihre Höhe und schrumpfen zurück, statt zu springen; der Pfeil dreht mit.
3. **Nichts springt beim Seitenwechsel:** die Zeile über dem Titel ist immer reserviert; Reiter (Orte · Inventar · Lager, Monat · Winterdienst · Export) behalten ihre Markierung über den Seitenwechsel und lassen sie zur neuen Wahl gleiten.
4. **Seiten blenden weich über** (200 ms, nur Deckkraft); dunkle Seiten nicht, damit kein Papier durchblitzt.
5. **Erledigtes gleitet weg**, die Bestätigung kommt von unten und geht nach fünf Sekunden ebenso ruhig.
6. **Typografie:** grosse Titel mit Zeilenhöhe ≥ 1.08 und Platz für Unterlängen, auch wenn sie gekürzt werden.
7. **Ein Tempo, eine Kurve:** `--ar-easing`, kurze Wege (≤ 24 px), keine Bewegung ohne Bedeutung. «Bewegung reduzieren» schaltet alles ab.
