-- ===========================================================================
-- Default license tiers and site copy.
--
-- Both tiers carry the same terms: the producer stays the author of the
-- instrumental and keeps a 33% songwriting/publishing share. The only
-- difference is exclusivity — a Lease leaves the beat on sale to other
-- artists, an Exclusive takes it off the market for good.
--
-- Prices and wording are editable at /admin/licenses, so treat these as the
-- starting point rather than the source of truth.
-- ===========================================================================

insert into public.license_types
  (slug, name, summary, default_price_cents, is_exclusive, sort_order, terms)
values
  (
    'lease',
    'Lease',
    'Record, release, perform and monetize. The beat stays available to others.',
    3300,
    false,
    10,
    'LEASE LICENSE

You receive the files listed at checkout.

WHAT YOU MAY DO
- Record your own vocals or instrumentation over the beat.
- Release the finished song commercially on all streaming and download platforms.
- Perform the song live, including paid performances.
- Use the song in monetized video content, including social platforms.

ROYALTIES AND CREDIT
- The producer remains the author of the underlying instrumental and is a 33% co-writer of any song built on it.
- The producer is entitled to 33% of all songwriting and publishing royalties from that song. Your recording (master) royalties are yours.
- Register the finished song with your PRO, distributor or publisher listing the producer for that 33% writer share. Do not register the instrumental itself in your own name.
- Credit "prod. by" the producer in the song title or description.

WHAT YOU MAY NOT DO
- Sell, license, give away or redistribute the instrumental on its own.
- Claim sole authorship of the instrumental, or register it with a content-ID system as your own work.
- Transfer this license to another artist or to a label. A label release needs its own license or an exclusive buyout.

EXCLUSIVITY
This license is non-exclusive. The producer may continue to license this same beat to other artists. If you want it taken off the market, buy the Exclusive tier.'
  ),
  (
    'exclusive',
    'Exclusive',
    'The beat is yours alone and never sold again.',
    33300,
    true,
    20,
    'EXCLUSIVE LICENSE

You receive the files listed at checkout.

WHAT YOU MAY DO
Everything a Lease allows, without limits: record, release, perform, broadcast, monetize and sync the finished song, with no cap on streams, sales, videos or performances.

WHAT MAKES THIS EXCLUSIVE
- The beat is permanently withdrawn from sale the moment payment clears. Nobody else can license it after you.
- It stays visible on the store, marked sold, so existing links keep working, but it cannot be purchased again.
- Lease licenses already sold to other artists before this purchase remain valid under their original terms. The producer will tell you what, if anything, was already licensed.

ROYALTIES AND CREDIT
These are the same as a Lease and are not changed by exclusivity:
- The producer remains the author of the underlying instrumental and is a 33% co-writer of any song built on it.
- The producer is entitled to 33% of all songwriting and publishing royalties from that song. Your recording (master) royalties are yours.
- Register the finished song with your PRO, distributor or publisher listing the producer for that 33% writer share. Do not register the instrumental itself in your own name.
- Credit "prod. by" the producer in the song title or description.

WHAT YOU MAY NOT DO
- Sell, license, give away or redistribute the instrumental on its own.
- Claim sole authorship of the instrumental.
- The producer may continue to use the beat in a portfolio, showreel or promotional context, but will not license it to another artist.'
  )
on conflict (slug) do nothing;

-- The home page leads with the grid and no headline. The row exists so
-- /admin/settings has something to edit; every field is empty, and an empty
-- field renders nothing at all rather than falling back to stock copy.
insert into public.site_settings (key, value)
values
  ('home_hero', jsonb_build_object('eyebrow', '', 'title', '', 'subtitle', ''))
on conflict (key) do nothing;
