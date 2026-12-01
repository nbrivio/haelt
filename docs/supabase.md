# Supabase einrichten (a—real)

Projekt `rzsnrimdxcfwtmjzwqmb` (`https://rzsnrimdxcfwtmjzwqmb.supabase.co`), eigenes Konto, Region Zürich. Entscheid: ADR 0019.

Was in `config.jsonc` steht, gilt als Quelle; das Dashboard nur zum Nachsehen. Die Liste unten ist die Kontrolle nach `config push`.

## Einstellungen im Dashboard (einmalig)

**Authentication → Sign In / Providers**
- Email: an. Confirm email: an. Secure email change: an.
- Allow new users to sign up: **aus** (Konten legt die Leitung an).
- Alle anderen Anbieter: aus.

**Authentication → URL Configuration**
- Site URL: `https://a-real.ryse-solutions.ch`
- Redirect URLs: `https://a-real.ryse-solutions.ch/**`, `http://localhost:3000/**`

**Authentication → Policies / Passwords**
- Mindestlänge 12, Klein- und Grossbuchstaben und Ziffern.
- Leaked password protection: an (falls im Plan verfügbar).

**Project Settings → Data API**
- Exposed schemas: nur `public`. Das Schema `private` bleibt aussen vor.

## Migrationen

Liegen in `supabase/migrations`, werden nur über das Repo eingespielt (nie von Hand im SQL-Editor).

Vorher lokal prüfen:

```sh
PGHOST=localhost PGUSER=postgres ./scripts/db-test.sh
```

Einspielen mit der CLI (ohne Installation über npx). Die CLI zielt standardmässig auf eine lokale Datenbank, fürs Projekt deshalb immer `--remote`:

```sh
npx supabase@latest login
npx supabase@latest link --project-ref rzsnrimdxcfwtmjzwqmb
npx supabase@latest db push --remote --dry-run
npx supabase@latest db push --remote
```

Die Einstellungen der Anmeldung stehen in `supabase/config.jsonc` (Selbstregistrierung aus, Passwort mindestens 12 Zeichen mit Gross- und Kleinbuchstaben und Ziffern, E-Mail bestätigen, Adresse der Seite, nur Schema `public`, Dateien höchstens 10 MB). Übernehmen mit:

```sh
npx supabase@latest config push
```

Danach im Dashboard unter **Advisors** Security und Performance prüfen.

## Konto für die Anmeldung anlegen

Selbstregistrierung ist aus. Konten legt die Leitung an, zum Start im Dashboard:

1. **Authentication → Users → Add user → Create new user**
2. E-Mail und Passwort (mindestens 12 Zeichen, Gross- und Kleinbuchstaben, Ziffern), **«Auto Confirm User»** an. So braucht es keinen E-Mail-Versand.
3. Mit diesen Angaben unter `a-real.ryse-solutions.ch/login` anmelden.

Für das erste echte Areal kommen später der Mandant in `organizations` und die Person in `members` (mit `user_id`, Rolle `lead`) dazu; bis zur Synchronisation arbeitet die App mit den Daten auf dem Gerät.

## Schlüssel

- `NEXT_PUBLIC_SUPABASE_URL` und `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: öffentlich, im Build.
- Dienstschlüssel (`service_role` bzw. Secret Key): nur in der Server-Funktion, nie im Repo, nie im Chat.
