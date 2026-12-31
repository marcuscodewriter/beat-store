-- ===========================================================================
-- DESTRUCTIVE. Removes everything the migrations in supabase/migrations create,
-- so they can be applied again from scratch.
--
-- Run this in the Supabase SQL editor, then re-run every migration in order,
-- then `npm run create-admin`.
--
-- Deletes every beat, order, licence tier and download token. There is no undo.
--
-- Two things it deliberately leaves alone:
--
--   * Storage files. Deleting rows from storage.objects here would leave the
--     real files stranded in the storage backend with no way to reach them, so
--     empty the covers / previews / deliverables buckets from the Storage page
--     BEFORE running this. The buckets themselves can stay: 0002 upserts them.
--
--   * auth.users. Your login survives, and create-admin re-grants access to the
--     same address (and resets the password if you pass one). To wipe logins
--     too, uncomment the last statement.
-- ===========================================================================

begin;

-- ---------------------------------------------------------------------------
-- Scheduled jobs. Dropped by name so 0006 can schedule cleanly again; skipped
-- where pg_cron is not installed.
-- ---------------------------------------------------------------------------
do $$
begin
  perform cron.unschedule('prune-orphan-uploads')
  where exists (select 1 from cron.job where jobname = 'prune-orphan-uploads');
exception
  when undefined_table or undefined_function or invalid_schema_name then
    null;
end
$$;

-- ---------------------------------------------------------------------------
-- Storage policies. These live on storage.objects, which this script does not
-- drop, so they must be removed by name or 0002 fails on "policy exists".
-- ---------------------------------------------------------------------------
drop policy if exists "public reads covers" on storage.objects;
drop policy if exists "public reads previews" on storage.objects;
drop policy if exists "admins read deliverables" on storage.objects;
drop policy if exists "admins write buckets" on storage.objects;
drop policy if exists "admins update buckets" on storage.objects;
drop policy if exists "admins delete buckets" on storage.objects;

-- ---------------------------------------------------------------------------
-- Tables. cascade takes the indexes, triggers, constraints and RLS policies
-- with them. Order does not matter because of cascade, but children are listed
-- first anyway to keep the intent readable.
-- ---------------------------------------------------------------------------
drop table if exists public.rate_limits cascade;
drop table if exists public.beat_play_stats cascade;
drop table if exists public.download_events cascade;
drop table if exists public.download_tokens cascade;
drop table if exists public.order_items cascade;
drop table if exists public.orders cascade;
drop table if exists public.webhook_events cascade;
drop table if exists public.beat_license_files cascade;
drop table if exists public.beat_licenses cascade;
drop table if exists public.beat_files cascade;
drop table if exists public.license_types cascade;
drop table if exists public.beat_tags cascade;
drop table if exists public.beats cascade;
drop table if exists public.tags cascade;
drop table if exists public.subscribers cascade;
drop table if exists public.coupons cascade;
drop table if exists public.site_settings cascade;
drop table if exists public.admins cascade;

-- ---------------------------------------------------------------------------
-- Functions
-- ---------------------------------------------------------------------------
drop function if exists public.list_beat_tags(integer);
drop function if exists public.list_beat_keys(integer);
-- Every signature browse_beats has ever had, so a reset from any point lands
-- with none of them left behind to make a later call ambiguous.
drop function if exists public.browse_beats(
  text, text[], text, integer, integer, text, uuid[], integer, integer, text[]
);
drop function if exists public.browse_beats(text, text[], text, integer, integer, text, uuid[]);
drop function if exists public.browse_beats(text, text[], text, integer, integer, text);
drop function if exists public.browse_beats(text, text[], text, integer, integer);
drop function if exists public.beats_search_query(text);
drop function if exists public.refresh_tags_text_for_tag();
drop function if exists public.refresh_beat_tags_text();
drop function if exists public.check_rate_limit(text, integer, integer);
drop function if exists public.consume_download_use(uuid);
drop function if exists public.claim_exclusive_sale(uuid, uuid);
drop function if exists public.reserve_exclusive(uuid, uuid, integer);
drop function if exists public.register_beat_play(uuid);
drop function if exists public.beat_is_public(uuid);
drop function if exists public.is_admin();
drop function if exists public.refresh_license_formats();
drop function if exists public.stamp_published_at();
drop function if exists public.normalize_order_email();
drop function if exists public.normalize_subscriber_email();
drop function if exists public.generate_order_number();
drop function if exists public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Enums. Must come after the tables whose columns use them.
-- ---------------------------------------------------------------------------
drop type if exists public.beat_status;
drop type if exists public.tag_kind;
drop type if exists public.beat_file_kind;
drop type if exists public.order_status;
drop type if exists public.payment_provider;
drop type if exists public.discount_kind;

commit;

-- Optional: also delete every login, including yours. Leave commented unless
-- you want to start from no users at all.
-- delete from auth.users;
