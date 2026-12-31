-- ===========================================================================
-- DESTRUCTIVE, but only to data. Empties the store so you can upload from a
-- clean slate, leaving the schema, functions, triggers, policies and enums
-- exactly as the migrations built them.
--
-- Run this in the Supabase SQL editor. No migrations to re-apply afterwards.
--
-- Goes: every beat, tag, order, download token, play count and subscriber.
-- Stays: your logins and admin grants, your licence tiers and their prices,
-- and your site settings.
--
-- Storage files are NOT touched — SQL cannot reach the storage backend, and
-- deleting storage.objects rows here would leave real files stranded with no
-- way to address them. Empty the buckets first with `npm run wipe-storage`,
-- or from the Storage page in the dashboard.
--
-- To wipe the licence tiers and settings too, uncomment the last section. To
-- tear the schema down entirely instead, use reset.sql.
-- ===========================================================================

begin;

-- ---------------------------------------------------------------------------
-- Orders and everything downstream of them.
--
-- order_items, download_tokens and download_events all cascade from orders, but
-- they are listed anyway so a partial run cannot leave a half-emptied store.
-- webhook_events is cleared too: its rows are the "already processed this event"
-- ledger, and keeping them would make replayed test webhooks silently no-op.
--
-- Note that `truncate ... cascade` follows foreign keys in both directions, and
-- order_items points at beats, so this statement reaches the beats table as
-- well. That is what the next section wants anyway. To clear only the sandbox
-- orders and KEEP your beats, run this instead and stop there:
--
--   delete from public.orders;
--   delete from public.webhook_events;
--
-- `delete` respects each key's own rule, so it takes the order rows, their items
-- and their tokens, and leaves the catalogue alone.
-- ---------------------------------------------------------------------------
truncate table
  public.download_events,
  public.download_tokens,
  public.order_items,
  public.orders,
  public.webhook_events
  cascade;

-- ---------------------------------------------------------------------------
-- Beats and everything attached to them.
--
-- beat_files, beat_licenses, beat_license_files, beat_tags and beat_play_stats
-- are all children of beats. Tags themselves go as well; the studio re-creates
-- them as you tag beats, so an empty store should not carry an old taxonomy.
-- ---------------------------------------------------------------------------
truncate table
  public.beat_play_stats,
  public.beat_license_files,
  public.beat_licenses,
  public.beat_files,
  public.beat_tags,
  public.beats,
  public.tags
  cascade;

-- ---------------------------------------------------------------------------
-- Collected addresses and throwaway counters.
--
-- rate_limits is a rolling window of request counts, so emptying it just means
-- everyone starts fresh.
-- ---------------------------------------------------------------------------
truncate table public.subscribers, public.rate_limits cascade;

-- ---------------------------------------------------------------------------
-- Optional: licence tiers, coupons and site settings.
--
-- Leave commented to keep the Lease / Exclusive tiers and prices you set up.
-- Uncommenting means re-running 0003_seed.sql to get the defaults back.
-- ---------------------------------------------------------------------------
-- truncate table public.coupons cascade;
-- truncate table public.license_types cascade;
-- truncate table public.site_settings cascade;

commit;
