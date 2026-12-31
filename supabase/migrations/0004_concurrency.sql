-- ---------------------------------------------------------------------------
-- 0004: makes the money paths safe under concurrency.
--
-- Three read-then-write sequences in the app were racy. Each is replaced by a
-- single statement the database resolves atomically:
--
--   1. Two buyers could pay for the same exclusive, because the "already sold"
--      check ran when the order was created and the flag was only stamped at
--      fulfilment.
--   2. Parallel downloads each read the same use_count and wrote count + 1, so
--      a link could be used more times than its budget allowed.
--   3. Rate limiting lived in process memory, which on serverless means one
--      counter per instance rather than one counter.
-- ---------------------------------------------------------------------------

-- --- 1. Exclusive reservations ---------------------------------------------

alter table public.beats
  add column if not exists exclusive_hold_order_id uuid
    references public.orders (id) on delete set null,
  add column if not exists exclusive_hold_expires_at timestamptz;

comment on column public.beats.exclusive_hold_order_id is
  'Order currently allowed to complete an exclusive purchase of this beat.';

/*
 * Takes, or renews, the right to buy this beat exclusively.
 *
 * Returns false when somebody else holds an unexpired claim or the beat is
 * already sold. The row is locked for the duration, so two callers arriving
 * together are serialised and exactly one of them wins. Holds lapse on their
 * own, so an abandoned checkout frees the beat without any cleanup job.
 */
create or replace function public.reserve_exclusive(
  target_beat_id uuid,
  holder_order_id uuid,
  hold_minutes integer default 30
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sold timestamptz;
  v_holder uuid;
  v_expires timestamptz;
begin
  select sold_exclusive_at, exclusive_hold_order_id, exclusive_hold_expires_at
    into v_sold, v_holder, v_expires
  from public.beats
  where id = target_beat_id
  for update;

  if not found or v_sold is not null then
    return false;
  end if;

  if v_holder is not null
     and v_holder <> holder_order_id
     and v_expires is not null
     and v_expires > now() then
    return false;
  end if;

  update public.beats
  set exclusive_hold_order_id = holder_order_id,
      exclusive_hold_expires_at = now() + make_interval(mins => hold_minutes)
  where id = target_beat_id;

  return true;
end;
$$;

/*
 * Marks an exclusive as sold, and reports whether this order is the sale.
 *
 * False means another order got there first: the payment has to be refunded
 * rather than delivered, so fulfilment needs to be able to tell the difference.
 */
create or replace function public.claim_exclusive_sale(
  target_beat_id uuid,
  holder_order_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sold timestamptz;
  v_holder uuid;
begin
  select sold_exclusive_at, exclusive_hold_order_id
    into v_sold, v_holder
  from public.beats
  where id = target_beat_id
  for update;

  if not found then
    return false;
  end if;

  -- Re-running fulfilment for the same order must stay a success; webhooks
  -- retry and the admin can fulfil by hand.
  if v_sold is not null then
    return v_holder is not distinct from holder_order_id;
  end if;

  update public.beats
  set sold_exclusive_at = now(),
      exclusive_hold_order_id = holder_order_id,
      exclusive_hold_expires_at = null
  where id = target_beat_id;

  update public.beat_licenses
  set is_active = false
  where beat_id = target_beat_id;

  return true;
end;
$$;

-- --- 2. Download budgets ----------------------------------------------------

/*
 * Spends one use of a download link and returns how many are left.
 *
 * A single conditional update, so concurrent downloads cannot each read the
 * same count. Returns null when the link is exhausted, expired or revoked,
 * which is the caller's signal to refuse the download.
 */
create or replace function public.consume_download_use(target_token_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_remaining integer;
begin
  update public.download_tokens
  set use_count = use_count + 1,
      last_used_at = now()
  where id = target_token_id
    and revoked_at is null
    and expires_at > now()
    and use_count < max_uses
  returning max_uses - use_count into v_remaining;

  return v_remaining;
end;
$$;

-- --- 3. Rate limiting -------------------------------------------------------

create table if not exists public.rate_limits (
  bucket_key text primary key,
  window_started_at timestamptz not null default now(),
  hits integer not null default 0
);

alter table public.rate_limits enable row level security;

/*
 * Fixed-window counter shared by every server instance.
 *
 * The upsert is one statement so simultaneous requests cannot both read a stale
 * count. Rows are keyed by caller and purpose, and stale ones are swept
 * opportunistically rather than by a scheduled job.
 */
create or replace function public.check_rate_limit(
  target_key text,
  max_hits integer,
  window_seconds integer
)
returns table (allowed boolean, retry_after_seconds integer)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_window_started timestamptz;
  v_hits integer;
begin
  insert into public.rate_limits as existing (bucket_key, window_started_at, hits)
  values (target_key, now(), 1)
  on conflict (bucket_key) do update
    set window_started_at = case
          when existing.window_started_at < now() - make_interval(secs => window_seconds)
          then now()
          else existing.window_started_at
        end,
        hits = case
          when existing.window_started_at < now() - make_interval(secs => window_seconds)
          then 1
          else existing.hits + 1
        end
  returning existing.window_started_at, existing.hits into v_window_started, v_hits;

  -- Roughly one sweep every hundred calls; the table stays small without a cron.
  if random() < 0.01 then
    delete from public.rate_limits
    where window_started_at < now() - interval '1 day';
  end if;

  if v_hits > max_hits then
    return query select
      false,
      greatest(
        1,
        ceil(
          extract(
            epoch from (v_window_started + make_interval(secs => window_seconds) - now())
          )
        )::integer
      );
  else
    return query select true, 0;
  end if;
end;
$$;

-- --- Grants -----------------------------------------------------------------
-- These decide who may buy what and how often; only the server, holding the
-- service role, is allowed to call them.

revoke execute on function public.reserve_exclusive(uuid, uuid, integer) from public;
revoke execute on function public.claim_exclusive_sale(uuid, uuid) from public;
revoke execute on function public.consume_download_use(uuid) from public;
revoke execute on function public.check_rate_limit(text, integer, integer) from public;

grant execute on function public.reserve_exclusive(uuid, uuid, integer) to service_role;
grant execute on function public.claim_exclusive_sale(uuid, uuid) to service_role;
grant execute on function public.consume_download_use(uuid) to service_role;
grant execute on function public.check_rate_limit(text, integer, integer) to service_role;
