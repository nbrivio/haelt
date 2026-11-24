# ADR 0003: Aufträge als reine Statusmaschine

Datum: 24.11.2026 · Status: angenommen

## Entscheid
`transitionOrder(order, action, actor)` ist eine reine Funktion ohne Speicher und Zeit. Sie entscheidet über jeden Statuswechsel und wird von Client und später vom Server verwendet.

## Regeln
- Leitung weist zu. Hauswartung übernimmt nur Unzugewiesenes für sich selbst. Reinigung weist sich nichts zu.
- Abbruch, Zurückweisung und Wiedereröffnung verlangen eine Begründung und die Rolle Leitung.
- Kritische Aufträge: kein direkter Abschluss, Foto als Nachweis, Prüfung durch eine andere Person als die ausführende.
- Änderungen tragen die erwartete Version. Ein veralteter Stand führt zu einem Konflikt und überschreibt nichts.

## Abweichung vom Spec
«Einfache Aufgaben dürfen bei konfigurierter Regel direkt abgeschlossen werden» ist vorerst fest verdrahtet: alle nicht-kritischen Aufträge dürfen direkt abgeschlossen werden. Die Regel wird konfigurierbar, sobald es Organisationseinstellungen gibt.
