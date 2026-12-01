# ADR 0018: Zugang vor der App (ein Benutzername, ein Passwort)

Datum: 28.11.2026 · Status: angenommen · Übergang; wird durch ADR 0019 (Anmeldung über Supabase) ersetzt

## Anlass

Die App soll unter `a-real.ryse-solutions.ch` erreichbar sein, aber nicht für alle. Eine Benutzerverwaltung gibt es noch nicht.

## Entscheid

- **Ein Zugang für alle:** `AREAL_LOGIN_USER` und `AREAL_LOGIN_PASSWORD` (mindestens 10 Zeichen) als Umgebungsvariablen auf dem Server. Nichts davon steht im Repository oder im Client.
- **Prüfung auf dem Server vor jeder Seite** (`src/proxy.ts`): ohne gültiges Zeichen geht jede Seite auf `/login`, Schnittstellen antworten mit 401. Frei sind nur `/login`, `/api/login` und unveränderliche Dateien (Skripte, Schriften, Marke, Service Worker, Manifest).
- **Zeichen:** Cookie `ar_zugang`, nur HTTP, Secure, SameSite Lax, 30 Tage. Inhalt: Ablaufzeit und HMAC. Der Schlüssel wird aus den Zugangsdaten abgeleitet: ein neues Passwort meldet alle Geräte ab.
- **Ohne Zugangsdaten** ist der ausgelieferte Build gesperrt. In der Entwicklung ist die App dann offen.
- **Anmelden** ist ein gewöhnliches Formular (ohne Skript, mit Passwortmanager). Falsche Angaben werden 0,7 s verzögert. Nach der Anmeldung geht es zur verlangten Seite, nur innerhalb der App.
- **Abmelden** steht im Menü der Person. Erfasstes bleibt auf dem Gerät.
- Seiten liegen neu unter `app/(app)/` mit eigenem Layout (Daten, «Wer arbeitet?», Kopf). `/login` steht ausserhalb. Die App ist für Suchmaschinen gesperrt (`robots`).

## Grenzen

- Kein Schutz pro Person: wer das Passwort kennt, sieht alles. «Wer arbeitet?» bleibt eine Auswahl ohne Prüfung.
- Keine Sperre nach Fehlversuchen. Das Passwort muss lang und zufällig sein.
- Die Daten liegen weiterhin nur auf dem jeweiligen Gerät; der Zugang schützt die App, nicht einen Server-Datenbestand. Die erfundenen Demo-Daten stehen im ausgelieferten Skript und sind damit ohne Anmeldung lesbar.
- Ohne Netz öffnet der Service Worker die App aus dem Vorrat, auch wenn das Zeichen abgelaufen ist. Das Gerät war dann früher angemeldet.

## Folgen

- Hosting braucht einen Next-Server (kein statischer Export).
- Mit Supabase entfällt dieser Zugang: Anmeldung mit E-Mail, Rechte über RLS.
