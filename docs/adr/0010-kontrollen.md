# 0010 · Kontrollen und Rundgänge

Datum: 25.11.2026 · Status: angenommen

## Kontext

Wiederkehrende Prüfungen (Spielplatz, Fluchtwege, Feuerlöscher, Turnhalle, Aussenrundgang) sind Alltag und teils sicherheitsrelevant. Bisher gab es nur Aufträge und Meldungen.

## Entscheid

- **Plan** (`ControlPlan`): was, wo, wie oft, Prüfpunkte; Punkte können als sicherheitsrelevant markiert sein. Anlegen nur Leitung (`control.plan`), mit Vorlagen als Ausgangspunkt.
- **Durchgang** (`ControlRun`): vor Ort ein Punkt pro Schritt, Antworten «In Ordnung», «Mangel», «Trifft nicht zu». Mangel braucht eine Beschreibung, Foto freiwillig. Durchführen: Leitung und Hauswartung (`control.run`).
- **Abschluss** schreibt den Durchgang, macht aus jedem Mangel einen Auftrag (kritisch bei sicherheitsrelevanten Punkten, sonst «Hoch», fällig am Folgetag) und setzt die nächste Fälligkeit (Intervall ab Abschluss, 07:00). Konflikt, wenn derselbe Plan inzwischen anderswo abgeschlossen wurde.
- **Sichtbarkeit:** «Kontrollen fällig» in «Heute», Seite `/kontrollen`, Suche, Verweis in «Aufträge». Kein eigener Platz im Dock.
- Datenbank v3 (Stores `controlPlans`, `controlRuns`); bestehende Demo-Geräte erhalten die Demo-Kontrollen einmalig.

Vorlagen sind bewusst allgemein und ersetzen weder Normen, Herstellerangaben noch Vorgaben der Gemeinde. Es gibt keine automatische Freigabe.

## Offen

Plan bearbeiten und pausieren, Kontrollen pro Objekt (Inventar), Rapport der Durchgänge als PDF, Erinnerung per Benachrichtigung (braucht Server).
