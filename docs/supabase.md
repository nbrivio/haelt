# Supabase einrichten (a—real)

Projekt `rzsnrimdxcfwtmjzwqmb`, eigenes Konto, Region Zürich. Entscheid: ADR 0019.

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

Einspielen über den Supabase-Connector oder mit der CLI:

```sh
npx supabase link --project-ref rzsnrimdxcfwtmjzwqmb
npx supabase db push
```

Danach im Dashboard unter **Advisors** Security und Performance prüfen.

## Erstes Areal anlegen

Bis es die Einrichtung in der App gibt, mit dem Dienstschlüssel (nie im Client, nie im Repo):
1. Person unter **Authentication → Users → Add user** anlegen (E-Mail, «Auto confirm»).
2. Mandant in `organizations`, Person in `members` mit `user_id` und Rolle `lead`.

## Schlüssel

- `NEXT_PUBLIC_SUPABASE_URL` und `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: öffentlich, im Build.
- Dienstschlüssel (`service_role` bzw. Secret Key): nur in der Server-Funktion, nie im Repo, nie im Chat.
