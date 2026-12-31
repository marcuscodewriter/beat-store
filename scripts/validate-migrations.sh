#!/usr/bin/env bash
#
# Applies every migration to a throwaway local database to catch SQL errors
# before they reach a real Supabase project. Requires a local Postgres server.
#
#   ./scripts/validate-migrations.sh
#
set -euo pipefail

cd "$(dirname "$0")/.."

DB="beatsite_migration_check_$$"

cleanup() {
  dropdb --if-exists "$DB" >/dev/null 2>&1 || true
}
trap cleanup EXIT

createdb "$DB"

psql -v ON_ERROR_STOP=1 -q -d "$DB" -f supabase/.validate/stub_supabase.sql

for file in supabase/migrations/*.sql; do
  echo "applying $(basename "$file")"
  psql -v ON_ERROR_STOP=1 -q -d "$DB" -f "$file"
done

echo
echo "running smoke checks"
psql -v ON_ERROR_STOP=1 -q -d "$DB" -f supabase/.validate/smoke.sql

echo
echo "tables:"
psql -At -d "$DB" -c \
  "select table_name from information_schema.tables where table_schema = 'public' order by table_name;"

echo
echo "policies: $(psql -At -d "$DB" -c "select count(*) from pg_policies where schemaname in ('public','storage');")"
echo "license tiers seeded: $(psql -At -d "$DB" -c 'select count(*) from public.license_types;')"
echo
echo "migrations applied cleanly"
