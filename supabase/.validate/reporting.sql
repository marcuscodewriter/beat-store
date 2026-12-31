-- Exercises the 0014 reporting functions against known data.
--
-- Not part of the migration set. `scripts/validate-reporting.sh` applies the
-- migrations to a throwaway database and then runs this, so the arithmetic in
-- the report functions is checked rather than just their syntax.

begin;

insert into public.beats (id, slug, title, bpm, musical_key, status, published_at)
values
  ('11111111-1111-1111-1111-111111111111', 'alpha', 'Alpha', 140, 'F# min', 'published', now()),
  ('22222222-2222-2222-2222-222222222222', 'bravo', 'Bravo', 145, 'F# min', 'published', now()),
  ('33333333-3333-3333-3333-333333333333', 'charlie', 'Charlie', 90, 'C maj', 'published', now()),
  ('44444444-4444-4444-4444-444444444444', 'delta', 'Delta', 140, 'A min', 'draft', null);

insert into public.tags (id, name, slug)
values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'Trap', 'trap'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'Soul', 'soul');

insert into public.beat_tags (beat_id, tag_id)
values
  ('11111111-1111-1111-1111-111111111111', 'aaaaaaaa-0000-0000-0000-000000000001'),
  ('22222222-2222-2222-2222-222222222222', 'aaaaaaaa-0000-0000-0000-000000000001'),
  ('33333333-3333-3333-3333-333333333333', 'aaaaaaaa-0000-0000-0000-000000000002');

-- Alpha and Bravo both played 100 times, Charlie 10, draft Delta 50.
-- Half of each beat's plays land outside a 7-day window.
insert into public.beat_play_stats (beat_id, day, plays)
values
  ('11111111-1111-1111-1111-111111111111', current_date, 50),
  ('11111111-1111-1111-1111-111111111111', current_date - 30, 50),
  ('22222222-2222-2222-2222-222222222222', current_date, 50),
  ('22222222-2222-2222-2222-222222222222', current_date - 30, 50),
  ('33333333-3333-3333-3333-333333333333', current_date, 5),
  ('33333333-3333-3333-3333-333333333333', current_date - 30, 5),
  ('44444444-4444-4444-4444-444444444444', current_date, 50);

-- Two paid leases on Alpha, one paid exclusive on Charlie, one abandoned
-- checkout on Bravo, and one refunded lease on Bravo that must not count.
insert into public.orders (id, customer_email, amount_cents, status, provider, paid_at, created_at)
values
  ('bbbbbbbb-0000-0000-0000-000000000001', 'a@example.com', 3300, 'paid', 'stripe', now(), now()),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'b@example.com', 3300, 'paid', 'stripe', now() - interval '30 days', now() - interval '30 days'),
  ('bbbbbbbb-0000-0000-0000-000000000003', 'c@example.com', 33300, 'paid', 'paypal', now(), now()),
  ('bbbbbbbb-0000-0000-0000-000000000004', 'd@example.com', 3300, 'pending', 'stripe', null, now()),
  ('bbbbbbbb-0000-0000-0000-000000000005', 'e@example.com', 3300, 'refunded', 'stripe', now(), now());

insert into public.order_items
  (order_id, beat_id, beat_title, beat_slug, license_name, unit_price_cents, quantity)
values
  ('bbbbbbbb-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'Alpha', 'alpha', 'Lease', 3300, 1),
  ('bbbbbbbb-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'Alpha', 'alpha', 'Lease', 3300, 1),
  ('bbbbbbbb-0000-0000-0000-000000000003', '33333333-3333-3333-3333-333333333333', 'Charlie', 'charlie', 'Exclusive', 33300, 1),
  ('bbbbbbbb-0000-0000-0000-000000000004', '22222222-2222-2222-2222-222222222222', 'Bravo', 'bravo', 'Lease', 3300, 1),
  ('bbbbbbbb-0000-0000-0000-000000000005', '22222222-2222-2222-2222-222222222222', 'Bravo', 'bravo', 'Lease', 3300, 1);

do $$
declare
  r record;
begin
  -- ---- All-time overview -------------------------------------------------
  select * into r from public.report_overview(null);

  -- 100 + 100 + 10 published; the draft beat's 50 are excluded.
  assert r.plays = 210, format('all-time plays: expected 210, got %s', r.plays);
  assert r.paid_orders = 3, format('paid orders: expected 3, got %s', r.paid_orders);
  assert r.paid_cents = 39900, format('paid cents: expected 39900, got %s', r.paid_cents);
  assert r.units_sold = 3, format('units: expected 3, got %s', r.units_sold);
  assert r.pending_orders = 1, format('pending orders: expected 1, got %s', r.pending_orders);
  assert r.pending_cents = 3300, format('pending cents: expected 3300, got %s', r.pending_cents);
  assert r.beats_published = 3, format('published: expected 3, got %s', r.beats_published);
  assert r.beats_draft = 1, format('draft: expected 1, got %s', r.beats_draft);
  assert r.beats_with_sales = 2, format('beats with sales: expected 2, got %s', r.beats_with_sales);

  -- ---- Windowed overview -------------------------------------------------
  -- Half the plays and one of the two Alpha leases fall outside 7 days.
  select * into r from public.report_overview(current_date - 7);
  assert r.plays = 105, format('7d plays: expected 105, got %s', r.plays);
  assert r.paid_orders = 2, format('7d paid orders: expected 2, got %s', r.paid_orders);
  assert r.paid_cents = 36600, format('7d paid cents: expected 36600, got %s', r.paid_cents);

  -- ---- Per-beat conversion ----------------------------------------------
  -- Charlie: 1 sale on 10 plays = 10%. Alpha: 2 on 100 = 2%. Charlie ranks first.
  select * into r
  from public.report_beat_conversion(null, 0, false, 25)
  limit 1;
  assert r.slug = 'charlie', format('top converter: expected charlie, got %s', r.slug);
  assert r.conversion = 10.00, format('charlie conversion: expected 10.00, got %s', r.conversion);
  assert r.revenue_cents = 33300, format('charlie revenue: expected 33300, got %s', r.revenue_cents);

  select * into r
  from public.report_beat_conversion(null, 0, false, 25)
  where slug = 'alpha';
  assert r.plays = 100, format('alpha plays: expected 100, got %s', r.plays);
  assert r.units_sold = 2, format('alpha units: expected 2, got %s', r.units_sold);
  assert r.revenue_cents = 6600, format('alpha revenue: expected 6600, got %s', r.revenue_cents);
  assert r.conversion = 2.00, format('alpha conversion: expected 2.00, got %s', r.conversion);

  -- The draft beat never appears, however many plays it has.
  assert not exists (
    select 1 from public.report_beat_conversion(null, 0, false, 200) where slug = 'delta'
  ), 'draft beat leaked into the conversion report';

  -- min_plays keeps the thin sample out.
  assert not exists (
    select 1 from public.report_beat_conversion(null, 50, false, 200) where slug = 'charlie'
  ), 'min_plays did not exclude charlie at 10 plays';

  -- ---- Played but never sold --------------------------------------------
  -- Bravo only ever had a refunded sale, so it belongs here.
  select * into r from public.report_beat_conversion(null, 1, true, 25) limit 1;
  assert r.slug = 'bravo', format('unsold list: expected bravo first, got %s', r.slug);
  assert r.plays = 100, format('bravo plays: expected 100, got %s', r.plays);
  assert r.units_sold = 0, format('bravo units: expected 0, got %s', r.units_sold);

  assert (select count(*) from public.report_beat_conversion(null, 1, true, 200)) = 1,
    'unsold list should contain only bravo';

  -- ---- By tag ------------------------------------------------------------
  -- Soul: charlie alone, 1/10 = 10%. Trap: alpha+bravo, 2/200 = 1%.
  select * into r from public.report_conversion_by('tag', null, 0) limit 1;
  assert r.label = 'Soul', format('top tag: expected Soul, got %s', r.label);
  assert r.conversion = 10.00, format('soul conversion: expected 10.00, got %s', r.conversion);

  select * into r from public.report_conversion_by('tag', null, 0) where label = 'Trap';
  assert r.beats = 2, format('trap beats: expected 2, got %s', r.beats);
  assert r.plays = 200, format('trap plays: expected 200, got %s', r.plays);
  assert r.units_sold = 2, format('trap units: expected 2, got %s', r.units_sold);
  assert r.conversion = 1.00, format('trap conversion: expected 1.00, got %s', r.conversion);

  -- ---- By tempo ----------------------------------------------------------
  -- Bands come back in tempo order, not by rate: 80-99 before 140-159.
  select * into r from public.report_conversion_by('tempo', null, 0) limit 1;
  assert r.label = '80-99', format('first tempo band: expected 80-99, got %s', r.label);

  select * into r from public.report_conversion_by('tempo', null, 0) where label = '140-159';
  assert r.beats = 2, format('140-159 beats: expected 2, got %s', r.beats);
  assert r.plays = 200, format('140-159 plays: expected 200, got %s', r.plays);
  assert r.conversion = 1.00, format('140-159 conversion: expected 1.00, got %s', r.conversion);

  -- ---- By key ------------------------------------------------------------
  -- Alpha and Bravo share a key and fold into one row.
  select * into r from public.report_conversion_by('key', null, 0) where label = 'F# min';
  assert r.beats = 2, format('F# min beats: expected 2, got %s', r.beats);
  assert r.plays = 200, format('F# min plays: expected 200, got %s', r.plays);

  select * into r from public.report_conversion_by('key', null, 0) limit 1;
  assert r.label = 'C maj', format('top key: expected C maj, got %s', r.label);

  raise notice 'reporting checks passed';
end $$;

do $$
begin
  begin
    perform public.report_conversion_by('nonsense', null, 0);
    raise exception 'a bad dimension should have been rejected';
  exception
    when invalid_parameter_value or raise_exception then
      raise notice 'bad dimension rejected';
  end;
end $$;

rollback;
