-- ---------------------------------------------------------------------------
-- 0009: filtering by tempo and key, and ordering by fewest plays.
--
-- Tempo and key are the two things a writer actually shops on — a verse sits in
-- one key at one tempo, and a beat outside either is not a candidate no matter
-- how well it matches the words in the search box. Both are columns on the beat
-- already; this puts them in the same single query as the search and the tags,
-- so a filtered page still costs one round trip however big the library gets.
--
-- Ordering by price goes at the same time. It sorted the grid by the cheapest
-- active tier, which with one lease price across the catalogue put beats in an
-- order that looked arbitrary, and offered a choice nobody browsing a beat store
-- makes. `least-played` replaces it and earns its place: it is the only ordering
-- that surfaces the beats the grid has never shown anybody.
--
-- Self-contained: run it whether or not 0007 and 0008 have been applied.
-- ---------------------------------------------------------------------------

/*
 * Replaced rather than overloaded, as in 0007 and 0008. Leaving an older arity
 * callable makes a defaulted call ambiguous, which Postgres reports as the
 * function not existing at all.
 */
drop function if exists public.browse_beats(text, text[], text, integer, integer);
drop function if exists public.browse_beats(text, text[], text, integer, integer, text);
drop function if exists public.browse_beats(text, text[], text, integer, integer, text, uuid[]);

create or replace function public.browse_beats(
  search text default null,
  tag_slugs text[] default null,
  sort text default 'newest',
  page_size integer default 24,
  page_offset integer default 0,
  seed text default null,
  beat_ids uuid[] default null,
  bpm_min integer default null,
  bpm_max integer default null,
  musical_keys text[] default null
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
      greatest(coalesce(page_offset, 0), 0) as skip,
      -- A blank seed would order every shuffle identically, which is worse than
      -- no shuffle at all because it looks broken rather than fixed.
      coalesce(nullif(seed, ''), 'shuffle') as mix,
      nullif(beat_ids, '{}') as only,
      /*
       * A range entered backwards is read as a range, not as nothing: 140 to 90
       * means the same as 90 to 140 to whoever typed it. Written out rather than
       * least/greatest because those ignore nulls, which would turn a lone
       * minimum into a range of exactly that one tempo.
       */
      case
        when bpm_min is not null and bpm_max is not null then least(bpm_min, bpm_max)
        else bpm_min
      end as low,
      case
        when bpm_min is not null and bpm_max is not null then greatest(bpm_min, bpm_max)
        else bpm_max
      end as high,
      -- Keys are typed by hand, so "F# Minor" and "f# minor" have to be the same
      -- filter. Both sides are folded the same way, here and in the facet list.
      (
        select array_agg(distinct lower(btrim(k)))
        from unnest(coalesce(musical_keys, '{}'::text[])) as k
        where btrim(k) <> ''
      ) as keys
  ),
  matched as (
    select b.*
    from public.beats b, params p
    where b.status = 'published'
      -- An unpublished or deleted beat drops out of a wishlist by itself.
      and (p.only is null or b.id = any (p.only))
      and (p.tsq is null or b.search_vector @@ p.tsq)
      /*
       * A beat with no tempo recorded is outside every range. Keeping it in
       * would be a guess, and the guess is wrong in the direction that wastes
       * the visitor's time: they asked for something they can rap over.
       */
      and (p.low is null or (b.bpm is not null and b.bpm >= p.low))
      and (p.high is null or (b.bpm is not null and b.bpm <= p.high))
      and (p.keys is null or lower(btrim(b.musical_key)) = any (p.keys))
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
      case
        when params.ordering = 'shuffle' then md5(params.mix || p.id::text)
      end asc nulls last,
      -- Without a list to take an order from, `given` has nothing to say and
      -- falls through to the default below.
      case
        when params.ordering = 'given' and params.only is not null
        then array_position(params.only, p.id)
      end asc nulls last,
      case when params.ordering = 'relevance' then p.rank end desc nulls last,
      case when params.ordering = 'popular' then p.play_count end desc nulls last,
      case when params.ordering = 'least-played' then p.play_count end asc nulls last,
      case when params.ordering = 'oldest' then coalesce(p.published_at, p.created_at) end
        asc nulls last,
      case
        when params.ordering in
          ('shuffle', 'relevance', 'popular', 'least-played', 'oldest')
          or (params.ordering = 'given' and params.only is not null)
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
 * Keys worth offering as a filter.
 *
 * Read from the beats rather than from a fixed list of the twenty-four keys, for
 * the same reason the tag facets are: an option that leads to an empty grid is
 * worse than no option. Grouped case- and space-insensitively so one key is
 * offered once however it was typed, and capped by how many beats are in each
 * key so it is the rare spellings that fall off the end, then listed
 * alphabetically because that is how anyone looks for a key in a list.
 */
create or replace function public.list_beat_keys(max_keys integer default 60)
returns table (musical_key text, beat_count bigint)
language sql
stable
as $$
  select common.musical_key, common.beat_count
  from (
    select min(btrim(b.musical_key)) as musical_key, count(*) as beat_count
    from public.beats b
    where b.status = 'published'
      and btrim(coalesce(b.musical_key, '')) <> ''
    group by lower(btrim(b.musical_key))
    order by count(*) desc
    limit least(greatest(coalesce(max_keys, 60), 1), 200)
  ) common
  order by common.musical_key asc;
$$;

/*
 * Both filters read a column that nothing indexed before, and both are asked
 * only about published beats, so the indexes are partial. The key index matches
 * the folded expression the filter compares on; anything else would be ignored.
 */
create index if not exists beats_bpm_published_idx
  on public.beats (bpm)
  where status = 'published';

create index if not exists beats_key_published_idx
  on public.beats (lower(btrim(musical_key)))
  where status = 'published';

grant execute on function
  public.browse_beats(
    text, text[], text, integer, integer, text, uuid[], integer, integer, text[]
  )
  to anon, authenticated;
grant execute on function public.list_beat_keys(integer) to anon, authenticated;
