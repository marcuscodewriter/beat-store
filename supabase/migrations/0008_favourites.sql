-- ---------------------------------------------------------------------------
-- 0008: browsing a given set of beats.
--
-- Starred beats are kept in the visitor's own browser, so the database has never
-- heard of them. Searching and paging that list in the browser instead would
-- mean a second, weaker search — no relevance ranking, no prefix matching, no
-- tag intersection — and a wishlist that behaved unlike the catalogue it was
-- built from.
--
-- So the caller may hand the list over and have the catalogue answer for it: the
-- same search, the same filters, the same paging, narrowed to those beats. The
-- extra ordering, `given`, keeps the caller's own order, which is how a wishlist
-- shows the most recently starred beat first without the database knowing when
-- anything was starred.
--
-- Self-contained: run it whether or not 0007 has been applied.
-- ---------------------------------------------------------------------------

/*
 * Replaced rather than overloaded, as in 0007. Leaving an older arity callable
 * makes a defaulted call ambiguous, which Postgres reports as the function not
 * existing at all.
 */
drop function if exists public.browse_beats(text, text[], text, integer, integer);
drop function if exists public.browse_beats(text, text[], text, integer, integer, text);

create or replace function public.browse_beats(
  search text default null,
  tag_slugs text[] default null,
  sort text default 'newest',
  page_size integer default 24,
  page_offset integer default 0,
  seed text default null,
  beat_ids uuid[] default null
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
      nullif(beat_ids, '{}') as only
  ),
  matched as (
    select b.*
    from public.beats b, params p
    where b.status = 'published'
      -- An unpublished or deleted beat drops out of a wishlist by itself.
      and (p.only is null or b.id = any (p.only))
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
      case when params.ordering = 'price-asc' then p.price_from_cents end asc nulls last,
      case when params.ordering = 'price-desc' then p.price_from_cents end desc nulls last,
      case when params.ordering = 'popular' then p.play_count end desc nulls last,
      case when params.ordering = 'oldest' then coalesce(p.published_at, p.created_at) end
        asc nulls last,
      case
        when params.ordering in
          ('shuffle', 'relevance', 'price-asc', 'price-desc', 'popular', 'oldest')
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

grant execute on function
  public.browse_beats(text, text[], text, integer, integer, text, uuid[])
  to anon, authenticated;
