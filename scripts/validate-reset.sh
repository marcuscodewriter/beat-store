#!/usr/bin/env bash
#
# Proves supabase/reset.sql really does return the database to a state where the
# migrations can be applied again: migrate, seed some rows, reset, migrate a
# second time on the same database. Requires a local Postgres server.
#
#   ./scripts/validate-reset.sh
#
set -euo pipefail

cd "$(dirname "$0")/.."

DB="beatsite_reset_check_$$"

cleanup() {
  dropdb --if-exists "$DB" >/dev/null 2>&1 || true
}
trap cleanup EXIT

createdb "$DB"
run() { psql -v ON_ERROR_STOP=1 -q -d "$DB" "$@"; }

run -f supabase/.validate/stub_supabase.sql

echo "first pass"
for file in supabase/migrations/*.sql; do
  run -f "$file"
done

# Give the reset something to actually remove.
run -c "insert into public.beats (slug, title, status) values ('reset-probe', 'Reset probe', 'published');"
run -c "insert into auth.users (id, email) values (gen_random_uuid(), 'keep-me@example.com');"

echo "resetting"
run -f supabase/reset.sql

remaining=$(psql -At -d "$DB" -c "
  select count(*) from pg_tables where schemaname = 'public';")
policies=$(psql -At -d "$DB" -c "
  select count(*) from pg_policies where schemaname = 'storage';")
types=$(psql -At -d "$DB" -c "
  select count(*) from pg_type t
  join pg_namespace n on n.oid = t.typnamespace
  where n.nspname = 'public' and t.typtype = 'e';")

echo "  public tables left:    $remaining"
echo "  storage policies left: $policies"
echo "  public enums left:     $types"

if [ "$remaining" != "0" ] || [ "$policies" != "0" ] || [ "$types" != "0" ]; then
  echo "reset left objects behind" >&2
  exit 1
fi

echo "second pass"
for file in supabase/migrations/*.sql; do
  run -f "$file"
done

run -f supabase/.validate/smoke.sql

users=$(psql -At -d "$DB" -c "select count(*) from auth.users;")
beats=$(psql -At -d "$DB" -c "select count(*) from public.beats where slug = 'reset-probe';")
tiers=$(psql -At -d "$DB" -c "select count(*) from public.license_types;")
buckets=$(psql -At -d "$DB" -c "select count(*) from storage.buckets;")

echo
echo "logins preserved:   $users (expected 1)"
echo "old beat removed:   $beats (expected 0)"
echo "tiers re-seeded:    $tiers (expected 2)"
echo "buckets configured: $buckets (expected 3)"

if [ "$users" != "1" ] || [ "$beats" != "0" ] || [ "$tiers" != "2" ] || [ "$buckets" != "3" ]; then
  echo "unexpected state after re-migrating" >&2
  exit 1
fi

echo
echo "reset.sql is safe to re-run: migrations applied cleanly twice"
