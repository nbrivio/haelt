#!/usr/bin/env bash
# Prüft die Migrationen gegen ein leeres Postgres: Nachbildung von Supabase, alle Migrationen, dann die Tests.
# Verbindung über die üblichen PG-Variablen (PGHOST, PGPORT, PGUSER, PGPASSWORD). Die Datenbank wird neu angelegt.
set -euo pipefail
cd "$(dirname "$0")/.."
DB="${PGDATABASE_TEST:-areal_test}"
psql -q -v ON_ERROR_STOP=1 -d postgres -c "drop database if exists $DB" -c "create database $DB"
run() { psql -q -v ON_ERROR_STOP=1 -d "$DB" -f "$1"; }
run supabase/tests/supabase-nachbildung.sql
for f in supabase/migrations/*.sql; do echo "Migration $(basename "$f")"; run "$f"; done
for f in supabase/tests/*.test.sql; do echo "Test $(basename "$f")"; psql -v ON_ERROR_STOP=1 -d "$DB" -f "$f" 2>&1 | sed -n 's/^.*NOTICE:  //p; /^—/p; /^Alle/p; /FEHLER/p'; test "${PIPESTATUS[0]}" -eq 0; done
