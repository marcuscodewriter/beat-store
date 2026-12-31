-- ---------------------------------------------------------------------------
-- 0013: the producer's writer share drops from 50% to 33%.
--
-- 0003 and 0011 are now written as 33%, but neither re-applies to a database
-- that has already run them, so the live tiers still promise 50%. This changes
-- them. Both tiers move together: the share has never depended on exclusivity,
-- and the terms say so in as many words.
--
-- Phrase-level substitutions rather than a rewrite, for the same reason as
-- 0012: the wording is editable at /admin/licenses and restating the full terms
-- would discard anything edited there. Bare '50%' is deliberately not used as
-- the pattern — it would rewrite any unrelated percentage that has since been
-- added to the text. Re-running this does nothing the second time.
--
-- Deliberately untouched: order_items.license_terms, the terms snapshotted onto
-- each order at purchase. Everyone who has already bought agreed to 50%, and
-- that is the deal they have. This applies to sales from here on.
-- ---------------------------------------------------------------------------

do $$
declare
  pair text[];
  pairs text[][] := array[
    array['50% co-writer', '33% co-writer'],
    array[
      '50% of all songwriting and publishing royalties',
      '33% of all songwriting and publishing royalties'
    ],
    array['50% writer share', '33% writer share']
  ];
begin
  foreach pair slice 1 in array pairs loop
    update public.license_types
    set terms = replace(terms, pair[1], pair[2]);
  end loop;
end $$;
