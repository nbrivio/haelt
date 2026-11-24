# ADR 0001: Web-first PWA im npm-Monorepo

Datum: 24.11.2026 · Status: angenommen

## Entscheid
Eine responsive PWA mit Next.js (App Router), React, striktem TypeScript und Tailwind. npm-Workspaces mit `apps/web`, `packages/domain`, `packages/data`.

## Abweichung vom Spec
Kapitel 10 sieht zusätzlich `packages/ui`, `packages/features` und `server/` vor. Komponenten und Features liegen vorerst in `apps/web`, weil es erst einen Verbraucher gibt. Sie werden ausgelagert, sobald ein zweiter entsteht. `server/` und `db/` entstehen mit Stufe 1.

## Folgen
- Detailseiten nutzen Query-Parameter (`/inventar/objekt?id=…`) und laufen vollständig im Browser, weil die Daten heute lokal liegen.
- Schrift: Inter mit Systemschrift als Fallback. Selbst gehostete Fontdateien sind offen.
