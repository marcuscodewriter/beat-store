-- ---------------------------------------------------------------------------
-- 0012: US spelling for the tier copy already in the database.
--
-- The store writes in US English and the seeded tiers did not: 0003 shipped
-- "monetise" in the Lease summary, and 0011 wrote "licence" throughout both
-- sets of terms. Those two files are now correct, but neither re-applies to a
-- database that has already run them — 0003 is `on conflict do nothing` and
-- Supabase will not replay a migration it has recorded — so the rows still
-- hold the old spellings. This corrects them in place.
--
-- Substitutions rather than a rewrite of the text, for one reason: the wording
-- is editable at /admin/licenses, and restating the full terms here would
-- silently throw away anything edited there. Each pair below changes spelling
-- and nothing else, and running it twice does nothing the second time.
--
-- Every pair is safe as a bare substring: "licence" -> "license" also turns
-- "licences" into "licenses" and "out-of-licence" into "out-of-license", and
-- "monetise" -> "monetize" carries "monetised" with it. That is not true of UK
-- spellings generally, which is why this is a fixed list of what the copy
-- actually contains rather than a general rule.
--
-- Deliberately untouched: order_items.license_terms, the copy of the terms
-- snapshotted onto each order at the moment of purchase. That is the contract
-- a buyer agreed to, and it stays worded exactly as they saw it.
-- ---------------------------------------------------------------------------

do $$
declare
  pair text[];
  pairs text[][] := array[
    array['licence', 'license'],
    array['Licence', 'License'],
    array['LICENCE', 'LICENSE'],
    array['monetise', 'monetize'],
    array['Monetise', 'Monetize'],
    array['organisation', 'organization'],
    array['Organisation', 'Organization'],
    array['catalogue', 'catalog'],
    array['Catalogue', 'Catalog']
  ];
begin
  foreach pair slice 1 in array pairs loop
    update public.license_types
    set
      terms = replace(terms, pair[1], pair[2]),
      summary = replace(summary, pair[1], pair[2]);
  end loop;
end $$;
