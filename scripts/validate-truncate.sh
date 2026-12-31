#!/usr/bin/env bash
#
# Proves supabase/truncate.sql empties the store without touching the schema:
# migrate, fill every table, truncate, then check what went and what stayed.
# Requires a local Postgres server.
#
#   ./scripts/validate-truncate.sh
#
set -euo pipefail

cd "$(dirname "$0")/.."

DB="beatsite_truncate_check_$$"

cleanup() {
  dropdb --if-exists "$DB" >/dev/null 2>&1 || true
}
trap cleanup EXIT

createdb "$DB"
run() { psql -v ON_ERROR_STOP=1 -q -d "$DB" "$@"; }
value() { psql -At -d "$DB" -c "$1"; }

run -f supabase/.validate/stub_supabase.sql

for file in supabase/migrations/*.sql; do
  run -f "$file"
done

tables_before=$(value "select count(*) from pg_tables where schemaname = 'public';")
functions_before=$(value "
  select count(*) from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public';")
policies_before=$(value "select count(*) from pg_policies where schemaname = 'public';")

# Fill the tables the wipe is meant to clear, plus the ones it must not.
run <<'SQL'
insert into auth.users (id, email) values ('11111111-1111-1111-1111-111111111111', 'admin@example.com');
insert into public.admins (user_id, email) values ('11111111-1111-1111-1111-111111111111', 'admin@example.com');

insert into public.beats (id, slug, title, status)
values ('22222222-2222-2222-2222-222222222222', 'truncate-probe', 'Truncate probe', 'published');

insert into public.tags (id, slug, name) values ('33333333-3333-3333-3333-333333333333', 'trap', 'Trap');
insert into public.beat_tags (beat_id, tag_id)
values ('22222222-2222-2222-2222-222222222222', '33333333-3333-3333-3333-333333333333');

insert into public.beat_files (id, beat_id, kind, storage_path, filename, size_bytes)
values ('44444444-4444-4444-4444-444444444444', '22222222-2222-2222-2222-222222222222',
        'mp3', '22222222-2222-2222-2222-222222222222/probe.mp3', 'probe.mp3', 1024);

insert into public.beat_licenses (id, beat_id, license_type_id, price_cents)
select '55555555-5555-5555-5555-555555555555', '22222222-2222-2222-2222-222222222222', id, 3300
from public.license_types order by sort_order limit 1;

insert into public.beat_license_files (beat_license_id, beat_file_id)
values ('55555555-5555-5555-5555-555555555555', '44444444-4444-4444-4444-444444444444');

insert into public.beat_play_stats (beat_id, plays)
values ('22222222-2222-2222-2222-222222222222', 7);

insert into public.orders (id, customer_email, amount_cents, currency, status, provider)
values ('66666666-6666-6666-6666-666666666666', 'buyer@example.com', 3300, 'USD', 'paid', 'stripe');

insert into public.order_items (order_id, beat_id, beat_title, beat_slug, license_name, unit_price_cents, files)
values ('66666666-6666-6666-6666-666666666666', '22222222-2222-2222-2222-222222222222',
        'Truncate probe', 'truncate-probe', 'Lease', 3300, '[]'::jsonb);

insert into public.download_tokens (id, order_id, token_hash, expires_at)
values ('77777777-7777-7777-7777-777777777777', '66666666-6666-6666-6666-666666666666',
        'hash', now() + interval '7 days');

insert into public.download_events (token_id) values ('77777777-7777-7777-7777-777777777777');

insert into public.webhook_events (provider, event_id) values ('stripe', 'evt_probe');
insert into public.subscribers (email) values ('fan@example.com');
insert into public.rate_limits (bucket_key, window_started_at, hits) values ('probe', now(), 3);
insert into public.coupons (code, kind, value) values ('PROBE', 'percent', 10);
SQL

echo "truncating"
run -f supabase/truncate.sql

emptied=0
for table in beats tags beat_tags beat_files beat_licenses beat_license_files \
             beat_play_stats orders order_items download_tokens download_events \
             webhook_events subscribers rate_limits; do
  count=$(value "select count(*) from public.$table;")
  printf '  %-20s %s\n' "$table" "$count"
  if [ "$count" != "0" ]; then
    echo "$table still has rows" >&2
    emptied=1
  fi
done

[ "$emptied" = "0" ] || exit 1

tables_after=$(value "select count(*) from pg_tables where schemaname = 'public';")
functions_after=$(value "
  select count(*) from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public';")
policies_after=$(value "select count(*) from pg_policies where schemaname = 'public';")

admins=$(value "select count(*) from public.admins;")
users=$(value "select count(*) from auth.users;")
tiers=$(value "select count(*) from public.license_types;")
settings=$(value "select count(*) from public.site_settings;")
buckets=$(value "select count(*) from storage.buckets;")

echo
echo "schema intact"
printf '  tables     %s -> %s\n' "$tables_before" "$tables_after"
printf '  functions  %s -> %s\n' "$functions_before" "$functions_after"
printf '  policies   %s -> %s\n' "$policies_before" "$policies_after"
echo
echo "preserved"
printf '  admins %s, logins %s, tiers %s, settings %s, buckets %s\n' \
  "$admins" "$users" "$tiers" "$settings" "$buckets"

if [ "$tables_before" != "$tables_after" ] ||
   [ "$functions_before" != "$functions_after" ] ||
   [ "$policies_before" != "$policies_after" ]; then
  echo "truncate.sql changed the schema" >&2
  exit 1
fi

if [ "$admins" != "1" ] || [ "$users" != "1" ] || [ "$tiers" != "2" ] ||
   [ "$settings" = "0" ] || [ "$buckets" != "3" ]; then
  echo "truncate.sql removed something it should have kept" >&2
  exit 1
fi

# A fresh upload has to work straight afterwards.
run -c "insert into public.beats (slug, title, status) values ('after-wipe', 'After wipe', 'draft');"
echo
echo "truncate.sql is safe: store emptied, schema and setup untouched"
