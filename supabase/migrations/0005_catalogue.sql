-- ---------------------------------------------------------------------------
-- 0005: makes the storefront work at thousands of beats.
--
-- The catalogue used to load every published beat and filter in the browser.
-- That is the right trade at a few dozen beats — toggling a tag is instant and
-- playback never stops — but it means the first paint carries the whole library,
-- and it stops being viable long before a few thousand rows.
--
-- Searching, filtering, sorting and paging all move into one query here. The
-- browser asks for a page at a time and keeps playing while it waits.
-- ---------------------------------------------------------------------------

-- --- 1. What a search actually looks at ------------------------------------

/*
 * Tag names, denormalised onto the beat.
 *
 * Searching "trap" has to match a beat tagged trap, and a tag lives two joins
 * away. Copying the names onto the row means one GIN lookup answers the whole
 * query instead of a join per candidate row.
 */
alter table public.beats
  add column if not exists tags_text text not null default '';

create or replace function public.refresh_beat_tags_text()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  target uuid := coalesce(new.beat_id, old.beat_id);
begin
  update public.beats b
  set tags_text = coalesce(
    (
      select string_agg(t.name, ' ' order by t.name)
      from public.beat_tags bt
      join public.tags t on t.id = bt.tag_id
      where bt.beat_id = b.id
    ),
    ''
  )
  where b.id = target;

  return null;
end;
$$;

drop trigger if exists beat_tags_refresh_text on public.beat_tags;
create trigger beat_tags_refresh_text
  after insert or delete on public.beat_tags
  for each row execute function public.refresh_beat_tags_text();

-- A renamed tag has to stop matching its old name.
create or replace function public.refresh_tags_text_for_tag()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.beats b
  set tags_text = coalesce(
    (
      select string_agg(t.name, ' ' order by t.name)
      from public.beat_tags bt
      join public.tags t on t.id = bt.tag_id
      where bt.beat_id = b.id
    ),
    ''
  )
  where exists (
    select 1 from public.beat_tags bt where bt.beat_id = b.id and bt.tag_id = new.id
  );

  return null;
end;
$$;

drop trigger if exists tags_refresh_beat_text on public.tags;
create trigger tags_refresh_beat_text
  after update of name on public.tags
  for each row execute function public.refresh_tags_text_for_tag();

-- Backfill for beats that already have tags.
update public.beats b
set tags_text = coalesce(
  (
    select string_agg(t.name, ' ' order by t.name)
    from public.beat_tags bt
    join public.tags t on t.id = bt.tag_id
    where bt.beat_id = b.id
  ),
  ''
);

/*
 * The search index, rebuilt with tags, BPM and relevance weighting.
 *
 * Title and tag matches outrank a passing mention in a description, which is
 * what makes a one-word search feel right. Titles and tags are indexed with the
 * 'simple' dictionary rather than 'english': beat titles are coined words, and
 * stemming them makes prefix matching unpredictable. Only the description, which
 * is the one field written as prose, gets stemmed.
 */
alter table public.beats drop column if exists search_vector;

alter table public.beats
  add column search_vector tsvector
  generated always as (
    setweight(to_tsvector('simple', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('simple', coalesce(tags_text, '')), 'B') ||
    setweight(
      to_tsvector('simple', coalesce(musical_key, '') || ' ' || coalesce(bpm::text, '')),
      'C'
    ) ||
    setweight(to_tsvector('english', coalesce(description, '')), 'D')
  ) stored;

create index if not exists beats_search_idx on public.beats using gin (search_vector);

-- "Most played" sorts the published set, so it gets its own index.
create index if not exists beats_play_count_idx
  on public.beats (play_count desc)
  where status = 'published';

/*
 * Turns what somebody typed into a tsquery, with the last word left open.
 *
 * Typing "tra" should already be showing trap beats, so every token matches as a
 * prefix. Input is reduced to letters, digits and spaces before it is quoted, so
 * no amount of punctuation can turn into query syntax.
 */
create or replace function public.beats_search_query(raw text)
returns tsquery
language sql
immutable
as $$
  select nullif(
    (
      select string_agg(quote_literal(token) || ':*', ' & ')
      from unnest(
        string_to_array(
          regexp_replace(lower(coalesce(raw, '')), '[^a-z0-9]+', ' ', 'g'),
          ' '
        )
      ) as token
      where token <> ''
    ),
    ''
  )::tsquery;
$$;

-- --- 2. One page of the catalogue ------------------------------------------

/*
 * Search, filter, sort and page the storefront in a single round trip.
 *
 * `total_count` is a window over the whole match, so the caller learns how many
 * beats matched without a second counting query. Every ordering ends on `id`:
 * without a unique tiebreak, two beats with the same price or timestamp can swap
 * places between requests and a paging reader sees one of them twice and the
 * other never.
 *
 * Price is worked out here rather than stored on the beat. It depends on which
 * tiers are active, which types are active, and whether the exclusive has sold,
 * so a stored copy would need to be invalidated from four directions; at this
 * size the lateral join is cheaper than that risk.
 */
create or replace function public.browse_beats(
  search text default null,
  tag_slugs text[] default null,
  sort text default 'newest',
  page_size integer default 24,
  page_offset integer default 0
)
returns table (
  total_count bigint,
  id uuid,
  slug text,
  title text,
  description text,
  bpm integer,
  musical_key text,
  cover_path text,
  preview_path text,
  duration_seconds numeric,
  is_featured boolean,
  sold_exclusive_at timestamptz,
  play_count integer,
  currency text,
  published_at timestamptz,
  created_at timestamptz,
  price_from_cents integer,
  cheapest_license_id uuid,
  license_count integer,
  tags jsonb
)
language sql
stable
as $$
  with params as (
    select
      public.beats_search_query(search) as tsq,
      nullif(tag_slugs, '{}') as slugs,
      coalesce(sort, 'newest') as ordering,
      least(greatest(coalesce(page_size, 24), 1), 48) as take,
      greatest(coalesce(page_offset, 0), 0) as skip
  ),
  matched as (
    select b.*
    from public.beats b, params p
    where b.status = 'published'
      and (p.tsq is null or b.search_vector @@ p.tsq)
      and (
        p.slugs is null
        or (
          select count(distinct t.slug)
          from public.beat_tags bt
          join public.tags t on t.id = bt.tag_id
          where bt.beat_id = b.id and t.slug = any (p.slugs)
        ) = cardinality(p.slugs)
      )
  ),
  priced as (
    select
      m.*,
      offers.price_from_cents,
      offers.cheapest_license_id,
      offers.license_count,
      case
        when (select tsq from params) is null then 0
        else ts_rank('{0.1, 0.3, 0.6, 1.0}'::float4[], m.search_vector, (select tsq from params))
      end as rank
    from matched m
    cross join lateral (
      select
        min(bl.price_cents)::integer as price_from_cents,
        (array_agg(bl.id order by bl.price_cents, bl.created_at))[1] as cheapest_license_id,
        count(*)::integer as license_count
      from public.beat_licenses bl
      join public.license_types lt on lt.id = bl.license_type_id
      where bl.beat_id = m.id
        and bl.is_active
        and lt.is_active
        -- A sold exclusive is no longer an offer, so it must not set the price.
        and not (m.sold_exclusive_at is not null and lt.is_exclusive)
    ) offers
  ),
  page as (
    select p.*, count(*) over () as total_count
    from priced p, params
    order by
      case when params.ordering = 'relevance' then p.rank end desc nulls last,
      case when params.ordering = 'price-asc' then p.price_from_cents end asc nulls last,
      case when params.ordering = 'price-desc' then p.price_from_cents end desc nulls last,
      case when params.ordering = 'popular' then p.play_count end desc nulls last,
      case when params.ordering = 'oldest' then coalesce(p.published_at, p.created_at) end
        asc nulls last,
      case
        when params.ordering in ('relevance', 'price-asc', 'price-desc', 'popular', 'oldest')
        then null
        else coalesce(p.published_at, p.created_at)
      end desc nulls last,
      p.id
    limit (select take from params)
    offset (select skip from params)
  )
  select
    page.total_count,
    page.id,
    page.slug,
    page.title,
    page.description,
    page.bpm,
    page.musical_key,
    page.cover_path,
    page.preview_path,
    page.duration_seconds,
    page.is_featured,
    page.sold_exclusive_at,
    page.play_count,
    page.currency,
    page.published_at,
    page.created_at,
    page.price_from_cents,
    page.cheapest_license_id,
    page.license_count,
    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object('id', t.id, 'name', t.name, 'slug', t.slug, 'kind', t.kind)
          order by t.name
        )
        from public.beat_tags bt
        join public.tags t on t.id = bt.tag_id
        where bt.beat_id = page.id
      ),
      '[]'::jsonb
    ) as tags
  from page;
$$;

/*
 * Tags worth showing as filters, most-used first.
 *
 * Once there are hundreds of tags, listing them all is noise; the caller takes
 * the top slice. Counts are over published beats only, so a filter is never
 * offered that leads to an empty grid.
 */
create or replace function public.list_beat_tags(max_tags integer default 40)
returns table (id uuid, name text, slug text, kind public.tag_kind, beat_count bigint)
language sql
stable
as $$
  select t.id, t.name, t.slug, t.kind, count(*) as beat_count
  from public.tags t
  join public.beat_tags bt on bt.tag_id = t.id
  join public.beats b on b.id = bt.beat_id
  where b.status = 'published'
  group by t.id, t.name, t.slug, t.kind
  order by count(*) desc, t.name asc
  limit least(greatest(coalesce(max_tags, 40), 1), 200);
$$;

-- Both read published rows only and are safe for anonymous visitors.
grant execute on function public.beats_search_query(text) to anon, authenticated;
grant execute on function public.browse_beats(text, text[], text, integer, integer)
  to anon, authenticated;
grant execute on function public.list_beat_tags(integer) to anon, authenticated;
