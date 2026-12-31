-- ---------------------------------------------------------------------------
-- 0014: conversion reporting.
--
-- The store already records both halves of the only number that tells a
-- producer what to make more of. `beat_play_stats` has plays per beat per day
-- and `order_items` has what sold; nothing has ever put them side by side. This
-- does, in Postgres rather than in the page, so the answer costs one round trip
-- whether the catalog holds fifty beats or five thousand.
--
-- All four functions are security invoker on purpose. Reading orders and play
-- stats is already restricted to admins by row level security, so the policies
-- do the authorization and there is no definer-rights function here that has to
-- remember to check. A non-admin session calling these gets zeros, not rows.
--
-- Every function takes `since` as a date, where null means all time. Windowed
-- plays come from the daily rollup and windowed sales from `orders.paid_at`, so
-- both sides of a ratio are measured over the same days.
-- ---------------------------------------------------------------------------

/*
 * Shared base. Both report functions group over this, so the definition of a
 * play and of a sale lives in exactly one place.
 *
 * Published beats only: a draft cannot be bought, so its conversion rate is not
 * a fact about the beat. Sales count `paid` alone — refunded and disputed
 * orders are money that left again, and a chargeback should not read as demand.
 */
create or replace function public.beat_performance(since date default null)
returns table (
  beat_id uuid,
  slug text,
  title text,
  bpm integer,
  musical_key text,
  plays bigint,
  units_sold bigint,
  revenue_cents bigint
)
language sql
stable
set search_path = public
as $$
  with played as (
    select ps.beat_id as id, sum(ps.plays)::bigint as plays
    from public.beat_play_stats ps
    where since is null or ps.day >= since
    group by ps.beat_id
  ),
  sold as (
    select
      oi.beat_id as id,
      sum(oi.quantity)::bigint as units_sold,
      sum(oi.unit_price_cents::bigint * oi.quantity)::bigint as revenue_cents
    from public.order_items oi
    join public.orders o on o.id = oi.order_id
    where o.status = 'paid'
      and oi.beat_id is not null
      and (since is null or o.paid_at >= since)
    group by oi.beat_id
  )
  select
    b.id,
    b.slug,
    b.title,
    b.bpm,
    nullif(btrim(coalesce(b.musical_key, '')), ''),
    coalesce(played.plays, 0),
    coalesce(sold.units_sold, 0),
    coalesce(sold.revenue_cents, 0)
  from public.beats b
  left join played on played.id = b.id
  left join sold on sold.id = b.id
  where b.status = 'published';
$$;

/*
 * One row of headline numbers. Plays and order figures respect `since`; the
 * beat counts are current state, because "how many beats are live" is not a
 * question about a date range.
 *
 * Plays are counted over published beats only, matching `beat_performance`, so
 * the headline and the per-beat table below it describe the same population and
 * add up. Historical plays on a beat since unpublished drop out of both.
 * Revenue is order-level and so is not comparable in the same way: an order can
 * contain a beat that has since been unpublished.
 *
 * Also replaces the counting the overview page used to do in JavaScript, which
 * pulled every order and every beat over the wire and silently stopped at
 * PostgREST's 1000-row ceiling — under-reporting the moment the catalog or the
 * order book outgrew it.
 */
create or replace function public.report_overview(since date default null)
returns table (
  plays bigint,
  paid_orders bigint,
  paid_cents bigint,
  units_sold bigint,
  pending_orders bigint,
  pending_cents bigint,
  beats_published bigint,
  beats_draft bigint,
  beats_with_sales bigint
)
language sql
stable
set search_path = public
as $$
  select
    (
      select coalesce(sum(ps.plays), 0)::bigint
      from public.beat_play_stats ps
      join public.beats b on b.id = ps.beat_id
      where b.status = 'published'
        and (since is null or ps.day >= since)
    ),
    (
      select count(*)::bigint
      from public.orders o
      where o.status = 'paid' and (since is null or o.paid_at >= since)
    ),
    (
      select coalesce(sum(o.amount_cents), 0)::bigint
      from public.orders o
      where o.status = 'paid' and (since is null or o.paid_at >= since)
    ),
    (
      select coalesce(sum(oi.quantity), 0)::bigint
      from public.order_items oi
      join public.orders o on o.id = oi.order_id
      where o.status = 'paid' and (since is null or o.paid_at >= since)
    ),
    (
      select count(*)::bigint
      from public.orders o
      where o.status = 'pending' and (since is null or o.created_at >= since)
    ),
    (
      select coalesce(sum(o.amount_cents), 0)::bigint
      from public.orders o
      where o.status = 'pending' and (since is null or o.created_at >= since)
    ),
    (select count(*)::bigint from public.beats b where b.status = 'published'),
    (select count(*)::bigint from public.beats b where b.status = 'draft'),
    (
      select count(distinct oi.beat_id)::bigint
      from public.order_items oi
      join public.orders o on o.id = oi.order_id
      where o.status = 'paid'
        and oi.beat_id is not null
        and (since is null or o.paid_at >= since)
    );
$$;

/*
 * Per-beat conversion, in the two orderings that answer something.
 *
 * `only_unsold` false ranks by conversion rate: what to make more of. True
 * ranks the beats with plays and no sales by plays: what to reprice, re-preview
 * or retire. `min_plays` keeps a beat with one play and one sale from topping
 * the first list at 100%.
 */
create or replace function public.report_beat_conversion(
  since date default null,
  min_plays integer default 0,
  only_unsold boolean default false,
  row_limit integer default 25
)
returns table (
  beat_id uuid,
  slug text,
  title text,
  bpm integer,
  musical_key text,
  plays bigint,
  units_sold bigint,
  revenue_cents bigint,
  conversion numeric
)
language sql
stable
set search_path = public
as $$
  select
    bp.beat_id,
    bp.slug,
    bp.title,
    bp.bpm,
    bp.musical_key,
    bp.plays,
    bp.units_sold,
    bp.revenue_cents,
    case
      when bp.plays = 0 then 0
      else round(bp.units_sold::numeric * 100 / bp.plays, 2)
    end
  from public.beat_performance(since) bp
  where bp.plays >= coalesce(min_plays, 0)
    and (not coalesce(only_unsold, false) or bp.units_sold = 0)
  order by
    case
      when coalesce(only_unsold, false) then bp.plays::numeric
      when bp.plays = 0 then -1
      else bp.units_sold::numeric * 100 / bp.plays
    end desc,
    bp.revenue_cents desc,
    bp.title asc
  limit least(greatest(coalesce(row_limit, 25), 1), 200);
$$;

/*
 * The same ratio grouped three ways, which is where a production decision
 * actually comes from: one beat converting well is luck, a tempo band
 * converting well twice over is a direction.
 *
 * Tag rows count a beat once per tag it carries, so the plays column sums to
 * more than the store's total when beats are multiply tagged. That is correct
 * for comparing tags against each other and wrong for adding up, hence the
 * separate overview.
 */
create or replace function public.report_conversion_by(
  dimension text,
  since date default null,
  min_plays integer default 0
)
returns table (
  label text,
  beats bigint,
  plays bigint,
  units_sold bigint,
  revenue_cents bigint,
  conversion numeric
)
language plpgsql
stable
set search_path = public
as $$
begin
  if dimension is null or dimension not in ('tag', 'tempo', 'key') then
    raise exception 'dimension must be one of tag, tempo, key (got %)', dimension;
  end if;

  if dimension = 'tag' then
    return query
      select
        t.name,
        count(*)::bigint,
        sum(bp.plays)::bigint,
        sum(bp.units_sold)::bigint,
        sum(bp.revenue_cents)::bigint,
        case
          when sum(bp.plays) = 0 then 0
          else round(sum(bp.units_sold)::numeric * 100 / sum(bp.plays), 2)
        end
      from public.beat_performance(since) bp
      join public.beat_tags bt on bt.beat_id = bp.beat_id
      join public.tags t on t.id = bt.tag_id
      group by t.name
      having sum(bp.plays) >= coalesce(min_plays, 0)
      order by 6 desc, 5 desc, 1 asc;

  elsif dimension = 'tempo' then
    return query
      select
        band.name,
        count(*)::bigint,
        sum(band.plays)::bigint,
        sum(band.units_sold)::bigint,
        sum(band.revenue_cents)::bigint,
        case
          when sum(band.plays) = 0 then 0
          else round(sum(band.units_sold)::numeric * 100 / sum(band.plays), 2)
        end
      from (
        select
          case
            when bp.bpm is null then 'Unknown'
            when bp.bpm < 80 then 'Under 80'
            when bp.bpm < 100 then '80-99'
            when bp.bpm < 120 then '100-119'
            when bp.bpm < 140 then '120-139'
            when bp.bpm < 160 then '140-159'
            else '160+'
          end as name,
          -- Sorts the bands by tempo rather than by rate: reading a trend
          -- across tempo needs them in tempo order.
          coalesce(bp.bpm, 100000) as sort_key,
          bp.plays,
          bp.units_sold,
          bp.revenue_cents
        from public.beat_performance(since) bp
      ) band
      group by band.name
      having sum(band.plays) >= coalesce(min_plays, 0)
      order by min(band.sort_key) asc;

  else
    return query
      select
        coalesce(bp.musical_key, 'Unknown'),
        count(*)::bigint,
        sum(bp.plays)::bigint,
        sum(bp.units_sold)::bigint,
        sum(bp.revenue_cents)::bigint,
        case
          when sum(bp.plays) = 0 then 0
          else round(sum(bp.units_sold)::numeric * 100 / sum(bp.plays), 2)
        end
      from public.beat_performance(since) bp
      group by coalesce(bp.musical_key, 'Unknown')
      having sum(bp.plays) >= coalesce(min_plays, 0)
      order by 6 desc, 5 desc, 1 asc;
  end if;
end;
$$;

/*
 * The rollup's primary key leads with beat_id, so a "since this date" scan
 * across every beat could not use it. Orders are already indexed on
 * (status, created_at) but not on the paid date the revenue window filters on.
 */
create index if not exists beat_play_stats_day_idx
  on public.beat_play_stats (day);

create index if not exists orders_paid_at_idx
  on public.orders (paid_at)
  where status = 'paid';

grant execute on function public.beat_performance(date) to authenticated;
grant execute on function public.report_overview(date) to authenticated;
grant execute on function
  public.report_beat_conversion(date, integer, boolean, integer) to authenticated;
grant execute on function
  public.report_conversion_by(text, date, integer) to authenticated;
