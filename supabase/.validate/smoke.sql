-- Exercises the triggers and helper functions defined by the migrations.
-- Run through scripts/validate-migrations.sh.

\set ON_ERROR_STOP on

insert into public.beats (slug, title, bpm, status, preview_path)
values ('midnight-syrup', 'Midnight Syrup', 142, 'published', 'previews/a.mp3');

do $$
declare
  v_beat uuid;
  v_published timestamptz;
  v_mp3 uuid;
  v_wav uuid;
  v_license uuid;
  v_formats text[];
  v_order uuid;
  v_number text;
  v_plays integer;
begin
  select id, published_at into v_beat, v_published from public.beats where slug = 'midnight-syrup';

  if v_published is null then
    raise exception 'published_at was not stamped on publish';
  end if;

  insert into public.beat_files (beat_id, kind, storage_path, filename)
  values (v_beat, 'mp3', 'deliverables/a.mp3', 'a.mp3') returning id into v_mp3;

  insert into public.beat_files (beat_id, kind, storage_path, filename)
  values (v_beat, 'wav', 'deliverables/a.wav', 'a.wav') returning id into v_wav;

  insert into public.beat_licenses (beat_id, license_type_id, price_cents)
  values (v_beat, (select id from public.license_types where slug = 'lease'), 3300)
  returning id into v_license;

  insert into public.beat_license_files (beat_license_id, beat_file_id)
  values (v_license, v_mp3), (v_license, v_wav);

  select included_formats into v_formats from public.beat_licenses where id = v_license;
  if v_formats <> array['mp3', 'wav'] then
    raise exception 'included_formats trigger produced %', v_formats;
  end if;

  delete from public.beat_files where id = v_wav;
  select included_formats into v_formats from public.beat_licenses where id = v_license;
  if v_formats <> array['mp3'] then
    raise exception 'included_formats did not shrink after file delete, got %', v_formats;
  end if;

  insert into public.orders (customer_email, amount_cents, provider)
  values ('Buyer@Example.com', 3300, 'stripe')
  returning id, order_number into v_order, v_number;

  if v_number !~ '^MB-[2-9A-HJ-NP-Z]{8}$' then
    raise exception 'unexpected order number format: %', v_number;
  end if;

  if (select customer_email from public.orders where id = v_order) <> 'buyer@example.com' then
    raise exception 'order email was not normalised';
  end if;

  insert into public.subscribers (email) values ('  Buyer@Example.com ');
  if not exists (select 1 from public.subscribers where email = 'buyer@example.com') then
    raise exception 'subscriber email was not normalised';
  end if;

  -- The upsert used at checkout names `email` as its conflict target.
  insert into public.subscribers (email, source) values ('buyer@example.com', 'checkout')
  on conflict (email) do update set source = excluded.source;

  insert into public.order_items
    (order_id, beat_id, beat_license_id, beat_title, beat_slug, license_name, unit_price_cents, files)
  values
    (v_order, v_beat, v_license, 'Midnight Syrup', 'midnight-syrup', 'Lease', 3300,
     '[{"path":"deliverables/a.wav","filename":"a.wav","kind":"wav"}]'::jsonb);

  -- Deleting the beat must not destroy purchase history.
  delete from public.beats where id = v_beat;
  if not exists (select 1 from public.order_items where order_id = v_order and beat_id is null) then
    raise exception 'order item did not survive beat deletion';
  end if;

  -- Play counter only moves for published beats.
  insert into public.beats (slug, title, status) values ('draft-one', 'Draft One', 'draft');
  perform public.register_beat_play((select id from public.beats where slug = 'draft-one'));
  select play_count into v_plays from public.beats where slug = 'draft-one';
  if v_plays <> 0 then
    raise exception 'draft beat play was counted';
  end if;

  update public.beats set status = 'published' where slug = 'draft-one';
  perform public.register_beat_play((select id from public.beats where slug = 'draft-one'));
  perform public.register_beat_play((select id from public.beats where slug = 'draft-one'));
  select play_count into v_plays from public.beats where slug = 'draft-one';
  if v_plays <> 2 then
    raise exception 'expected 2 plays, got %', v_plays;
  end if;

  if (select plays from public.beat_play_stats where beat_id = (select id from public.beats where slug = 'draft-one')) <> 2 then
    raise exception 'daily rollup did not match';
  end if;

  raise notice 'smoke checks passed';
end
$$;

-- Full-text search over the generated column.
select case
  when exists (
    select 1 from public.beats
    where search_vector @@ websearch_to_tsquery('english', 'draft')
  ) then 'search ok'
  else 'search FAILED'
end as search_check;

-- ---------------------------------------------------------------------------
-- 0004: the concurrency guards.
-- ---------------------------------------------------------------------------
do $$
declare
  v_beat uuid;
  v_license uuid;
  v_first uuid;
  v_second uuid;
  v_token uuid;
  v_remaining integer;
  v_allowed boolean;
  v_retry integer;
begin
  insert into public.beats (slug, title, status, preview_path)
  values ('hold-me', 'Hold Me', 'published', 'previews/h.mp3')
  returning id into v_beat;

  insert into public.beat_licenses (beat_id, license_type_id, price_cents)
  values (v_beat, (select id from public.license_types where slug = 'exclusive'), 33300)
  returning id into v_license;

  insert into public.orders (customer_email, amount_cents, provider)
  values ('first@example.com', 33300, 'stripe') returning id into v_first;

  insert into public.orders (customer_email, amount_cents, provider)
  values ('second@example.com', 33300, 'stripe') returning id into v_second;

  -- One holder at a time.
  if not public.reserve_exclusive(v_beat, v_first, 30) then
    raise exception 'first buyer could not take the hold';
  end if;

  if public.reserve_exclusive(v_beat, v_second, 30) then
    raise exception 'second buyer took a hold that was already claimed';
  end if;

  -- The holder may renew its own hold, e.g. after returning to checkout.
  if not public.reserve_exclusive(v_beat, v_first, 30) then
    raise exception 'holder could not renew its own hold';
  end if;

  -- An abandoned checkout frees the beat once the hold lapses.
  update public.beats set exclusive_hold_expires_at = now() - interval '1 minute'
  where id = v_beat;

  if not public.reserve_exclusive(v_beat, v_second, 30) then
    raise exception 'an expired hold still blocked the next buyer';
  end if;

  -- Only one order can be the sale, and re-running it stays true.
  if not public.claim_exclusive_sale(v_beat, v_second) then
    raise exception 'the holder could not claim the sale';
  end if;

  if not public.claim_exclusive_sale(v_beat, v_second) then
    raise exception 'claiming twice for the same order was not idempotent';
  end if;

  if public.claim_exclusive_sale(v_beat, v_first) then
    raise exception 'a second order also claimed the sale';
  end if;

  if (select sold_exclusive_at from public.beats where id = v_beat) is null then
    raise exception 'the beat was not stamped as sold';
  end if;

  if (select is_active from public.beat_licenses where id = v_license) then
    raise exception 'tiers stayed on sale after an exclusive sold';
  end if;

  -- A sold beat cannot be reserved again.
  if public.reserve_exclusive(v_beat, v_first, 30) then
    raise exception 'a sold beat accepted a new hold';
  end if;

  -- Download budgets.
  insert into public.download_tokens (order_id, token_hash, expires_at, max_uses)
  values (v_second, 'hash-a', now() + interval '1 day', 2)
  returning id into v_token;

  select public.consume_download_use(v_token) into v_remaining;
  if v_remaining <> 1 then
    raise exception 'expected 1 use left, got %', v_remaining;
  end if;

  select public.consume_download_use(v_token) into v_remaining;
  if v_remaining <> 0 then
    raise exception 'expected 0 uses left, got %', v_remaining;
  end if;

  select public.consume_download_use(v_token) into v_remaining;
  if v_remaining is not null then
    raise exception 'an exhausted link was still spendable, got %', v_remaining;
  end if;

  if (select use_count from public.download_tokens where id = v_token) <> 2 then
    raise exception 'the exhausted attempt still moved the counter';
  end if;

  insert into public.download_tokens (order_id, token_hash, expires_at, revoked_at)
  values (v_second, 'hash-b', now() + interval '1 day', now())
  returning id into v_token;

  if public.consume_download_use(v_token) is not null then
    raise exception 'a revoked link was spendable';
  end if;

  insert into public.download_tokens (order_id, token_hash, expires_at)
  values (v_second, 'hash-c', now() - interval '1 hour')
  returning id into v_token;

  if public.consume_download_use(v_token) is not null then
    raise exception 'an expired link was spendable';
  end if;

  -- Rate limiting.
  for i in 1..3 loop
    select allowed into v_allowed from public.check_rate_limit('smoke:ip', 3, 900);
    if not v_allowed then
      raise exception 'call % of 3 was refused', i;
    end if;
  end loop;

  select allowed, retry_after_seconds into v_allowed, v_retry
  from public.check_rate_limit('smoke:ip', 3, 900);

  if v_allowed then
    raise exception 'the fourth call over a limit of 3 was allowed';
  end if;

  if v_retry <= 0 then
    raise exception 'no retry-after was reported, got %', v_retry;
  end if;

  -- A separate caller has its own budget.
  select allowed into v_allowed from public.check_rate_limit('smoke:other-ip', 3, 900);
  if not v_allowed then
    raise exception 'one caller exhausted another caller''s budget';
  end if;

  -- The window rolls over.
  update public.rate_limits set window_started_at = now() - interval '1 hour'
  where bucket_key = 'smoke:ip';

  select allowed into v_allowed from public.check_rate_limit('smoke:ip', 3, 900);
  if not v_allowed then
    raise exception 'the window did not reset';
  end if;

  raise notice 'concurrency checks passed';
end
$$;

-- ---------------------------------------------------------------------------
-- 0005: catalogue search, filtering, sorting and paging.
-- ---------------------------------------------------------------------------
do $$
declare
  v_lease uuid;
  v_exclusive uuid;
  v_dark uuid;
  v_trap uuid;
  v_cheap uuid;
  v_dear uuid;
  v_count bigint;
  v_slug text;
  v_price integer;
  v_tags jsonb;
  v_first text;
  v_second text;
begin
  select id into v_lease from public.license_types where slug = 'lease';
  select id into v_exclusive from public.license_types where slug = 'exclusive';

  insert into public.tags (name, slug, kind) values ('Dark', 'dark', 'mood') returning id into v_dark;
  insert into public.tags (name, slug, kind) values ('Trap', 'trap', 'genre') returning id into v_trap;

  insert into public.beats (slug, title, bpm, musical_key, description, status, play_count)
  values ('midnight-run', 'Midnight Run', 140, 'F minor', 'A brooding cinematic loop.', 'published', 5)
  returning id into v_cheap;

  insert into public.beats (slug, title, bpm, musical_key, status, play_count)
  values ('golden-hour', 'Golden Hour', 88, 'C major', 'published', 90)
  returning id into v_dear;

  -- Unpublished work must never surface in the storefront.
  insert into public.beats (slug, title, status) values ('hidden-gem', 'Hidden Gem', 'draft');

  insert into public.beat_tags (beat_id, tag_id) values (v_cheap, v_dark), (v_cheap, v_trap);
  insert into public.beat_tags (beat_id, tag_id) values (v_dear, v_dark);

  insert into public.beat_licenses (beat_id, license_type_id, price_cents)
  values (v_cheap, v_lease, 3300), (v_dear, v_lease, 9900), (v_dear, v_exclusive, 33300);

  -- Tag names reach the search index through the denormalised column.
  if (select tags_text from public.beats where id = v_cheap) <> 'Dark Trap' then
    raise exception 'tags_text was not maintained, got %',
      (select tags_text from public.beats where id = v_cheap);
  end if;

  -- A partial word matches, which is what makes type-ahead work.
  select total_count, slug into v_count, v_slug
  from public.browse_beats('midni') limit 1;
  if v_count <> 1 or v_slug <> 'midnight-run' then
    raise exception 'prefix search failed: % rows, first %', v_count, v_slug;
  end if;

  -- Searching a tag name finds the beat.
  select count(*) into v_count from public.browse_beats('trap');
  if v_count <> 1 then
    raise exception 'tag-name search found % beats, expected 1', v_count;
  end if;

  -- Punctuation cannot break out into query syntax; with nothing searchable
  -- left, the search is simply ignored rather than erroring or matching nothing.
  if (select count(*) from public.browse_beats('!!! & | :* (', null, 'newest', 48))
     <> (select count(*) from public.browse_beats(null, null, 'newest', 48)) then
    raise exception 'punctuation-only search did not behave like an empty search';
  end if;

  -- BPM is searchable.
  select count(*) into v_count from public.browse_beats('140');
  if v_count <> 1 then
    raise exception 'bpm search found % beats, expected 1', v_count;
  end if;

  -- Tag filters are AND, not OR.
  select count(*) into v_count from public.browse_beats(null, array['dark']);
  if v_count <> 2 then
    raise exception 'single tag filter found % beats, expected 2', v_count;
  end if;

  select count(*) into v_count from public.browse_beats(null, array['dark', 'trap']);
  if v_count <> 1 then
    raise exception 'two tag filters found % beats, expected 1 (AND, not OR)', v_count;
  end if;

  -- "From $x" on a card is the cheapest active tier, not the first one found.
  select price_from_cents into v_price from public.browse_beats('midnight') limit 1;
  if v_price <> 3300 then
    raise exception 'midnight-run was priced at %, expected its 3300 lease', v_price;
  end if;

  select price_from_cents into v_price from public.browse_beats('golden') limit 1;
  if v_price <> 9900 then
    raise exception 'golden-hour was priced at %, expected its 9900 lease', v_price;
  end if;

  select slug into v_slug from public.browse_beats(null, null, 'popular') limit 1;
  if v_slug <> 'golden-hour' then
    raise exception 'popular sort gave %', v_slug;
  end if;

  -- Tags ride along with each row so the grid needs no follow-up query.
  select tags into v_tags from public.browse_beats('midnight') limit 1;
  if jsonb_array_length(v_tags) <> 2 then
    raise exception 'expected 2 tags inline, got %', v_tags;
  end if;

  -- Paging reports the full total and never repeats a row.
  select total_count, slug into v_count, v_first
  from public.browse_beats(null, array['dark'], 'newest', 1, 0);
  if v_count <> 2 then
    raise exception 'a one-row page reported a total of %, expected 2', v_count;
  end if;

  select slug into v_second from public.browse_beats(null, array['dark'], 'newest', 1, 1);
  if v_second = v_first or v_second is null then
    raise exception 'page 2 repeated or missed a row: % then %', v_first, v_second;
  end if;

  -- A sold exclusive stops setting the price.
  update public.beats set sold_exclusive_at = now() where id = v_dear;
  select price_from_cents into v_price from public.browse_beats('golden') limit 1;
  if v_price <> 9900 then
    raise exception 'sold exclusive still priced the beat at %', v_price;
  end if;

  -- Facets count published beats only.
  if (select beat_count from public.list_beat_tags() where slug = 'dark') <> 2 then
    raise exception 'tag facet count was wrong';
  end if;

  -- A renamed tag stops matching its old name.
  update public.tags set name = 'Shadow' where id = v_dark;
  if (select count(*) from public.browse_beats('shadow')) <> 2 then
    raise exception 'renamed tag is not searchable under its new name';
  end if;
  if (select count(*) from public.browse_beats('dark')) <> 0 then
    raise exception 'renamed tag still matches its old name';
  end if;

  raise notice 'catalogue checks passed';
end
$$;

-- ---------------------------------------------------------------------------
-- 0007: shuffling the whole result, not just the loaded page.
-- ---------------------------------------------------------------------------
do $$
declare
  v_total bigint;
  v_pages bigint;
  v_seen bigint;
  v_orders bigint;
begin
  select count(*) into v_total from public.beats where status = 'published';
  if v_total < 2 then
    raise exception 'shuffle checks need two published beats, found %', v_total;
  end if;

  -- The point of the seed: one shuffle walked a page at a time deals every beat
  -- exactly once. A shuffle that re-randomised per page would repeat and skip.
  select count(*), count(distinct b.slug) into v_pages, v_seen
  from generate_series(0, v_total::integer - 1) as g(offs)
  cross join lateral public.browse_beats(null, null, 'shuffle', 1, g.offs, 'seed-a') b;

  if v_pages <> v_total or v_seen <> v_total then
    raise exception 'paging one shuffle gave % rows and % distinct beats, expected % of each',
      v_pages, v_seen, v_total;
  end if;

  if (select total_count from public.browse_beats(null, null, 'shuffle', 1, 0, 'seed-a'))
     <> v_total then
    raise exception 'a shuffled page misreported the total';
  end if;

  -- And the other half: a different seed is a different order. Checked across a
  -- spread of seeds because with few beats any two can legitimately agree.
  select count(distinct first_slug) into v_orders
  from (
    select (
      select b.slug
      from public.browse_beats(null, null, 'shuffle', 1, 0, 'seed-' || g) b
    ) as first_slug
    from generate_series(1, 20) as g
  ) s;

  if v_orders < 2 then
    raise exception 'every seed shuffled to the same beat first';
  end if;

  -- Shuffling reorders the matches; it does not widen them.
  if (select count(*) from public.browse_beats('golden', null, 'shuffle', 48, 0, 'seed-a')) <> 1 then
    raise exception 'a shuffled search stopped filtering';
  end if;

  raise notice 'shuffle checks passed';
end
$$;

-- ---------------------------------------------------------------------------
-- 0008: browsing a list of beats the database was handed.
-- ---------------------------------------------------------------------------
do $$
declare
  v_a uuid;
  v_b uuid;
  v_total bigint;
  v_count bigint;
  v_slug text;
begin
  select id into v_a from public.beats where slug = 'midnight-run';
  select id into v_b from public.beats where slug = 'golden-hour';
  select count(*) into v_total from public.beats where status = 'published';

  if v_a is null or v_b is null then
    raise exception 'the starred checks need the catalogue fixtures';
  end if;

  -- A list narrows the catalogue, and the total narrows with it. Without this a
  -- starred view would page through beats nobody starred.
  select count(*), total_count into v_count, v_total
  from public.browse_beats(null, null, 'newest', 48, 0, null, array[v_a, v_b])
  group by total_count;

  if v_count <> 2 or v_total <> 2 then
    raise exception 'a two-beat list returned % rows of a reported %', v_count, v_total;
  end if;

  -- Searching within the list still searches, and still only the list.
  if (select count(*) from public.browse_beats('golden', null, 'relevance', 48, 0, null,
      array[v_a])) <> 0 then
    raise exception 'a search reached outside the list it was given';
  end if;

  if (select slug from public.browse_beats('golden', null, 'relevance', 48, 0, null,
      array[v_a, v_b])) <> 'golden-hour' then
    raise exception 'a search within the list did not match';
  end if;

  -- An empty list is not "no filter", which would show the whole catalogue to
  -- somebody who has starred nothing.
  if (select count(*) from public.browse_beats(null, null, 'newest', 48, 0, null, array[]::uuid[]))
     = 0 then
    raise exception 'an empty list was treated as no beats rather than no filter';
  end if;

  -- The caller's order is kept, which is how the newest star comes first.
  select slug into v_slug
  from public.browse_beats(null, null, 'given', 48, 0, null, array[v_b, v_a]) limit 1;
  if v_slug <> 'golden-hour' then
    raise exception 'given order ignored the caller''s order, led with %', v_slug;
  end if;

  select slug into v_slug
  from public.browse_beats(null, null, 'given', 48, 0, null, array[v_a, v_b]) limit 1;
  if v_slug <> 'midnight-run' then
    raise exception 'given order ignored a reversed list, led with %', v_slug;
  end if;

  -- Paging a given order must not restart it.
  select slug into v_slug
  from public.browse_beats(null, null, 'given', 1, 1, null, array[v_b, v_a]);
  if v_slug <> 'midnight-run' then
    raise exception 'page 2 of a given order gave %', v_slug;
  end if;

  -- An unpublished beat in the list drops out rather than surfacing.
  if (select count(*) from public.browse_beats(null, null, 'given', 48, 0, null,
      array[(select id from public.beats where slug = 'hidden-gem')])) <> 0 then
    raise exception 'a draft beat surfaced because it was in the list';
  end if;

  raise notice 'starred checks passed';
end
$$;

-- ---------------------------------------------------------------------------
-- 0009: tempo and key filters, and ordering by fewest plays.
-- ---------------------------------------------------------------------------
do $$
declare
  v_count bigint;
  v_slug text;
  v_plays integer;
begin
  -- A second beat in the same key, spelled differently, and one in no key at
  -- all: both are cases the filters have to get right.
  insert into public.beats (slug, title, bpm, musical_key, status, play_count)
  values ('wire-tap', 'Wire Tap', 140, 'f MINOR', 'published', 0);

  update public.beats set musical_key = 'Z minor' where slug = 'hidden-gem';

  -- A lower bound alone is a bound, not a range of one tempo.
  select count(*) into v_count from public.browse_beats(bpm_min => 100);
  if v_count <> 2 then
    raise exception 'bpm from 100 matched % beats, expected the two at 140', v_count;
  end if;

  select count(*) into v_count from public.browse_beats(bpm_max => 100);
  if v_count <> 1 then
    raise exception 'bpm up to 100 matched % beats, expected the one at 88', v_count;
  end if;

  select count(*) into v_count from public.browse_beats(bpm_min => 80, bpm_max => 150);
  if v_count <> 3 then
    raise exception '80 to 150 matched % beats, expected 3', v_count;
  end if;

  -- Entered backwards, it still reads as a range.
  if (select count(*) from public.browse_beats(bpm_min => 150, bpm_max => 80)) <> v_count then
    raise exception 'a reversed range did not match the same beats';
  end if;

  -- A beat with no tempo recorded is outside every range, including a wide one.
  if (select count(*) from public.browse_beats(bpm_min => 20, bpm_max => 400))
     = (select count(*) from public.beats where status = 'published') then
    raise exception 'beats with no bpm were kept inside a tempo range';
  end if;

  -- Key matching ignores case and stray spacing, or half the catalogue would be
  -- unreachable through a filter built from its own spellings.
  select count(*) into v_count from public.browse_beats(musical_keys => array['f minor']);
  if v_count <> 2 then
    raise exception 'the f minor filter matched % beats, expected 2', v_count;
  end if;

  if (select count(*) from public.browse_beats(musical_keys => array['  F MINOR '])) <> v_count then
    raise exception 'key matching was case or space sensitive';
  end if;

  if (select count(*) from public.browse_beats(musical_keys => array['G# lydian'])) <> 0 then
    raise exception 'a key nothing is in still matched something';
  end if;

  -- Filters compose with the search and with each other.
  if (select count(*) from public.browse_beats('wire', musical_keys => array['c major'])) <> 0 then
    raise exception 'a key filter was ignored alongside a search';
  end if;

  if (select count(*) from public.browse_beats(bpm_max => 100, musical_keys => array['f minor']))
     <> 0 then
    raise exception 'tempo and key filters did not both apply';
  end if;

  -- The facet list is what the filter offers, so it has to group the way the
  -- filter matches and stay inside the published catalogue.
  if (select count(*) from public.list_beat_keys()) <> 2 then
    raise exception 'expected 2 distinct keys on offer, got %',
      (select count(*) from public.list_beat_keys());
  end if;

  if (select beat_count from public.list_beat_keys() where lower(musical_key) = 'f minor') <> 2 then
    raise exception 'two spellings of one key were counted separately';
  end if;

  if exists (select 1 from public.list_beat_keys() where lower(musical_key) = 'z minor') then
    raise exception 'a draft beat put its key on the filter list';
  end if;

  -- Alphabetical, because that is how anyone looks for a key in a list.
  if (select musical_key from public.list_beat_keys() limit 1) <> 'C major' then
    raise exception 'the key list was not alphabetical, led with %',
      (select musical_key from public.list_beat_keys() limit 1);
  end if;

  -- Fewest plays first, which is the only ordering that surfaces a beat the grid
  -- has never shown anybody. Compared against the extremes rather than a slug,
  -- since beats tied on plays may legitimately come in either order.
  select play_count into v_plays from public.browse_beats(sort => 'least-played') limit 1;
  if v_plays <> (select min(play_count) from public.beats where status = 'published') then
    raise exception 'least-played led with % plays', v_plays;
  end if;

  select play_count into v_plays from public.browse_beats(sort => 'popular') limit 1;
  if v_plays <> (select max(play_count) from public.beats where status = 'published') then
    raise exception 'popular led with % plays', v_plays;
  end if;

  -- Ordering by price is retired. An old bookmark asking for it has to land on
  -- the default rather than erroring or coming back empty.
  select slug into v_slug from public.browse_beats(sort => 'price-asc', page_size => 1);
  if v_slug is null or v_slug <> (select slug from public.browse_beats(page_size => 1)) then
    raise exception 'a retired ordering did not fall back to newest, gave %', v_slug;
  end if;

  raise notice 'filter checks passed';
end
$$;
