#!/usr/bin/env bash
#
# Applies the migrations to a throwaway local database, seeds a small known
# catalog, and asserts the numbers the reporting functions return. Requires a
# local Postgres server, same as validate-migrations.sh.
#
#   ./scripts/validate-reporting.sh
#
set -euo pipefail

cd "$(dirname "$0")/.."

DB="beatsite_reporting_check_$$"

cleanup() {
  dropdb --if-exists "$DB" >/dev/null 2>&1 || true
}
trap cleanup EXIT

createdb "$DB"

psql -v ON_ERROR_STOP=1 -q -d "$DB" -f supabase/.validate/stub_supabase.sql

for file in supabase/migrations/*.sql; do
  psql -v ON_ERROR_STOP=1 -q -d "$DB" -f "$file"
done

psql -v ON_ERROR_STOP=1 -q -d "$DB" -f supabase/.validate/reporting.sql

echo "reporting numbers check out"
