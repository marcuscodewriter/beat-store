import { createPublicClient } from "@/lib/supabase/public";
import { coverUrl, previewUrl } from "@/lib/storage/paths";
import { groupBy, mapLicenseOffer, mapLicenseType, mapTag } from "@/lib/beats/mappers";
import type {
  BeatDetail,
  BeatSummary,
  CatalogPage,
  CatalogQuery,
  CatalogSort,
  KeyFacet,
  LicenseOffer,
  LicenseType,
  TagFacet,
  TagSummary,
} from "@/lib/types";

/**
 * Beats per page.
 *
 * Sized to fill the four-column grid several rows deep, so the first screen is
 * full and the next page is fetched before anyone reaches the bottom.
 */
export const CATALOG_PAGE_SIZE = 24;

/** How many tags are offered as filters before the list becomes noise. */
const TAG_FACET_LIMIT = 40;

/** How many keys are offered before the dropdown stops being scannable. */
const KEY_FACET_LIMIT = 60;

/** How many keys one query may name, so a hand-made request stays bounded. */
const KEY_FILTER_LIMIT = 24;

/**
 * The tempo a filter may ask for, matching what the admin form accepts.
 *
 * Bounds rather than validation: a request outside them is answered with the
 * nearest sensible tempo instead of an error, since there is nothing a visitor
 * could do about a number they did not type.
 */
const BPM_FLOOR = 20;
const BPM_CEILING = 400;

const sorts: CatalogSort[] = [
  "relevance",
  "shuffle",
  "given",
  "newest",
  "oldest",
  "popular",
  "least-played",
];

/**
 * Narrows an untrusted sort value; anything unknown falls back to newest.
 *
 * That covers a bookmark from when the grid could be ordered by price, which
 * lands on the default rather than on an error.
 */
export function parseSort(value: string | null | undefined): CatalogSort {
  return sorts.find((sort) => sort === value) ?? "newest";
}

/** Reads one end of a tempo range, or null for no bound at that end. */
function bpmBound(value: number | null | undefined): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return Math.min(Math.max(Math.round(value), BPM_FLOOR), BPM_CEILING);
}

/** Lowest-priced tier, which drives both the "from $x" label and quick-add. */
function cheapestOffer(offers: LicenseOffer[]): LicenseOffer | null {
  return offers.reduce<LicenseOffer | null>(
    (lowest, offer) => (!lowest || offer.priceCents < lowest.priceCents ? offer : lowest),
    null
  );
}

/**
 * One page of the storefront grid.
 *
 * Everything — the text match, the tag filter, the ordering, the total and the
 * tags shown on each card — comes back from a single database call, so the cost
 * of a page does not grow with the size of the library. Ranking by relevance
 * only makes sense when something was typed, so a blank search falls back to
 * whatever ordering was asked for.
 */
export async function browseBeats(query: CatalogQuery = {}): Promise<CatalogPage> {
  const supabase = createPublicClient();

  const search = query.search?.trim() ?? "";
  const limit = query.limit ?? CATALOG_PAGE_SIZE;
  const offset = Math.max(query.offset ?? 0, 0);
  const ids = query.ids?.length ? query.ids : null;
  const requested = query.sort ?? (search ? "relevance" : "newest");
  const narrowed = search ? requested : requested === "relevance" ? "newest" : requested;
  // The caller's order is only an order while there is a list to take it from.
  const sort = narrowed === "given" && !ids ? "newest" : narrowed;

  const bpmMin = bpmBound(query.bpmMin);
  const bpmMax = bpmBound(query.bpmMax);
  const keys = (query.keys ?? [])
    .map((key) => key.trim())
    .filter(Boolean)
    .slice(0, KEY_FILTER_LIMIT);

  /*
   * Everything optional is sent only when it is being used, which keeps ordinary
   * browsing working against a database where 0007, 0008 or 0009 has not been
   * applied yet. An argument the function does not declare is not ignored —
   * Postgres reports it as no such function — so this is the difference between
   * one filter failing and the whole catalogue failing if the code ships ahead
   * of its migration.
   */
  const { data, error } = await supabase.rpc("browse_beats", {
    search: search || null,
    tag_slugs: query.tags?.length ? query.tags : null,
    sort,
    page_size: limit,
    page_offset: offset,
    ...(sort === "shuffle" && query.seed ? { seed: query.seed } : {}),
    ...(ids ? { beat_ids: ids } : {}),
    ...(bpmMin !== null ? { bpm_min: bpmMin } : {}),
    ...(bpmMax !== null ? { bpm_max: bpmMax } : {}),
    ...(keys.length ? { musical_keys: keys } : {}),
  });

  if (error) throw new Error(`Failed to load catalog: ${error.message}`);

  const rows = data ?? [];
  const total = rows[0]?.total_count ?? 0;

  const beats = rows.map(
    (row) =>
      ({
        id: row.id,
        slug: row.slug,
        title: row.title,
        description: row.description,
        bpm: row.bpm,
        musicalKey: row.musical_key,
        coverUrl: coverUrl(row.cover_path),
        previewUrl: previewUrl(row.preview_path),
        durationSeconds: row.duration_seconds,
        isFeatured: row.is_featured,
        isSoldExclusive: Boolean(row.sold_exclusive_at),
        playCount: row.play_count,
        currency: row.currency,
        publishedAt: row.published_at,
        createdAt: row.created_at,
        tags: row.tags.map((tag) => ({ ...tag })),
        priceFromCents: row.price_from_cents,
        cheapestLicenseId: row.cheapest_license_id,
        licenseCount: row.license_count,
      }) satisfies BeatSummary
  );

  const served = offset + beats.length;

  return { beats, total, nextOffset: served < total ? served : null };
}

/**
 * Tags to offer as filters, most-used first.
 *
 * Counted over published beats only, so choosing a filter never leads to an
 * empty grid. Never throws: the grid is still usable with no filter chips.
 */
export async function getTagFacets(): Promise<TagFacet[]> {
  try {
    const supabase = createPublicClient();
    const { data, error } = await supabase.rpc("list_beat_tags", { max_tags: TAG_FACET_LIMIT });
    if (error) return [];

    return (data ?? []).map((row) => ({
      id: row.id,
      name: row.name,
      slug: row.slug,
      kind: row.kind,
      beatCount: row.beat_count,
    }));
  } catch {
    return [];
  }
}

/**
 * Keys to offer as a filter, commonest first, then listed alphabetically.
 *
 * Counted over published beats only, so choosing a key never leads to an empty
 * grid. Never throws: with no keys the filter simply is not offered, which is
 * also what happens before 0009 has been applied.
 */
export async function getKeyFacets(): Promise<KeyFacet[]> {
  try {
    const supabase = createPublicClient();
    const { data, error } = await supabase.rpc("list_beat_keys", { max_keys: KEY_FACET_LIMIT });
    if (error) return [];

    return (data ?? []).map((row) => ({ key: row.musical_key, beatCount: row.beat_count }));
  } catch {
    return [];
  }
}

export async function getBeatBySlug(slug: string): Promise<BeatDetail | null> {
  const supabase = createPublicClient();

  const { data: beat, error } = await supabase
    .from("beats")
    .select("*")
    .eq("slug", slug)
    .eq("status", "published")
    .maybeSingle();

  if (error) throw new Error(`Failed to load beat: ${error.message}`);
  if (!beat) return null;

  const [tagJoin, licenseRows, licenseTypeRows] = await Promise.all([
    supabase.from("beat_tags").select("tag_id").eq("beat_id", beat.id),
    supabase.from("beat_licenses").select("*").eq("beat_id", beat.id).eq("is_active", true),
    supabase.from("license_types").select("*").eq("is_active", true),
  ]);

  const tagIds = (tagJoin.data ?? []).map((row) => row.tag_id);
  const tagRows = tagIds.length
    ? await supabase.from("tags").select("*").in("id", tagIds)
    : { data: [] };

  const typesById = new Map((licenseTypeRows.data ?? []).map((row) => [row.id, row]));

  const isSoldExclusive = Boolean(beat.sold_exclusive_at);
  const licenses = (licenseRows.data ?? [])
    .flatMap((license) => {
      const type = typesById.get(license.license_type_id);
      return type ? [mapLicenseOffer(license, type)] : [];
    })
    // Once the exclusive tier sells, it is no longer on offer.
    .filter((offer) => !(isSoldExclusive && offer.isExclusive))
    .sort((a, b) => a.sortOrder - b.sortOrder || a.priceCents - b.priceCents);

  return {
    id: beat.id,
    slug: beat.slug,
    title: beat.title,
    description: beat.description,
    bpm: beat.bpm,
    musicalKey: beat.musical_key,
    coverUrl: coverUrl(beat.cover_path),
    previewUrl: previewUrl(beat.preview_path),
    durationSeconds: beat.duration_seconds,
    isFeatured: beat.is_featured,
    isSoldExclusive,
    playCount: beat.play_count,
    currency: beat.currency,
    publishedAt: beat.published_at,
    createdAt: beat.created_at,
    tags: (tagRows.data ?? []).map(mapTag).sort((a, b) => a.name.localeCompare(b.name)),
    priceFromCents: cheapestOffer(licenses)?.priceCents ?? null,
    cheapestLicenseId: cheapestOffer(licenses)?.id ?? null,
    licenseCount: licenses.length,
    licenses,
  };
}

/**
 * Narrows a list of beat ids to the ones the storefront can still show.
 *
 * For reconciling a starred list against the catalog. Only ids are selected, so
 * a few hundred of them cost one small query — the caller wants to know which
 * ones are gone, not anything about the ones that remain.
 *
 * The test is `published`, deliberately matching what `browse_beats` will return
 * rather than what is purchasable. A beat sold exclusively still appears in the
 * catalog, so it should stay on a wishlist too.
 */
export async function getAvailableBeatIds(ids: string[]): Promise<string[]> {
  const wanted = [...new Set(ids)];
  if (wanted.length === 0) return [];

  const supabase = createPublicClient();

  const { data, error } = await supabase
    .from("beats")
    .select("id")
    .in("id", wanted)
    .eq("status", "published");

  if (error) throw new Error(`Failed to check beats: ${error.message}`);
  return (data ?? []).map((row) => row.id);
}

/**
 * Batched sibling of getBeatBySlug for the cart, which holds a handful of slugs
 * at once. Five queries regardless of cart size, rather than one round trip per
 * line. Slugs that are missing, unpublished or exclusively sold are simply
 * absent from the result; callers decide how to report that.
 */
export async function getBeatsBySlugs(slugs: string[]): Promise<BeatDetail[]> {
  const wanted = [...new Set(slugs)];
  if (wanted.length === 0) return [];

  const supabase = createPublicClient();

  const { data: beatRows, error } = await supabase
    .from("beats")
    .select("*")
    .in("slug", wanted)
    .eq("status", "published");

  if (error) throw new Error(`Failed to load beats: ${error.message}`);
  const beats = beatRows ?? [];
  if (beats.length === 0) return [];

  const beatIds = beats.map((beat) => beat.id);

  const [tagJoin, licenseRows, licenseTypeRows] = await Promise.all([
    supabase.from("beat_tags").select("beat_id, tag_id").in("beat_id", beatIds),
    supabase.from("beat_licenses").select("*").in("beat_id", beatIds).eq("is_active", true),
    supabase.from("license_types").select("*").eq("is_active", true),
  ]);

  const usedTagIds = [...new Set((tagJoin.data ?? []).map((row) => row.tag_id))];
  const tagRows = usedTagIds.length
    ? await supabase.from("tags").select("*").in("id", usedTagIds)
    : { data: [] };

  const tagsById = new Map((tagRows.data ?? []).map((row) => [row.id, mapTag(row)]));
  const tagIdsByBeat = groupBy(tagJoin.data ?? [], (row) => row.beat_id);
  const licensesByBeat = groupBy(licenseRows.data ?? [], (row) => row.beat_id);
  const typesById = new Map((licenseTypeRows.data ?? []).map((row) => [row.id, row]));

  return beats.map((beat) => {
    const isSoldExclusive = Boolean(beat.sold_exclusive_at);

    const licenses = (licensesByBeat.get(beat.id) ?? [])
      .flatMap((license) => {
        const type = typesById.get(license.license_type_id);
        return type ? [mapLicenseOffer(license, type)] : [];
      })
      .filter((offer) => !(isSoldExclusive && offer.isExclusive))
      .sort((a, b) => a.sortOrder - b.sortOrder || a.priceCents - b.priceCents);

    const tags = (tagIdsByBeat.get(beat.id) ?? [])
      .map((row) => tagsById.get(row.tag_id))
      .filter((tag): tag is TagSummary => Boolean(tag))
      .sort((a, b) => a.name.localeCompare(b.name));

    return {
      id: beat.id,
      slug: beat.slug,
      title: beat.title,
      description: beat.description,
      bpm: beat.bpm,
      musicalKey: beat.musical_key,
      coverUrl: coverUrl(beat.cover_path),
      previewUrl: previewUrl(beat.preview_path),
      durationSeconds: beat.duration_seconds,
      isFeatured: beat.is_featured,
      isSoldExclusive,
      playCount: beat.play_count,
      currency: beat.currency,
      publishedAt: beat.published_at,
      createdAt: beat.created_at,
      tags,
      priceFromCents: cheapestOffer(licenses)?.priceCents ?? null,
      cheapestLicenseId: cheapestOffer(licenses)?.id ?? null,
      licenseCount: licenses.length,
      licenses,
    } satisfies BeatDetail;
  });
}

/**
 * Cheap query for sitemap generation and static params. Never throws: a build
 * without Supabase credentials should still succeed and fall back to rendering
 * beat pages on demand.
 */
export async function getPublishedBeatSlugs(): Promise<Array<{ slug: string; updatedAt: string }>> {
  try {
    const supabase = createPublicClient();
    const { data, error } = await supabase
      .from("beats")
      .select("slug, updated_at")
      .eq("status", "published")
      .order("published_at", { ascending: false, nullsFirst: false })
      .limit(1000);

    if (error) return [];
    return (data ?? []).map((row) => ({ slug: row.slug, updatedAt: row.updated_at }));
  } catch {
    return [];
  }
}

/**
 * License templates for the public /licenses page. Never throws so the page
 * still renders (with a notice) before Supabase is wired up.
 */
export async function getPublicLicenseTypes(): Promise<LicenseType[]> {
  try {
    const supabase = createPublicClient();
    const { data, error } = await supabase
      .from("license_types")
      .select("*")
      .eq("is_active", true)
      .order("sort_order", { ascending: true });

    if (error) return [];
    return (data ?? []).map(mapLicenseType);
  } catch {
    return [];
  }
}

export async function getTagBySlug(slug: string): Promise<TagSummary | null> {
  const supabase = createPublicClient();
  const { data, error } = await supabase.from("tags").select("*").eq("slug", slug).maybeSingle();
  if (error || !data) return null;
  return mapTag(data);
}

/**
 * License tiers for a beat, resolved server-side at checkout so a tampered
 * client cannot invent a price.
 */
export async function getLicenseOffer(
  beatSlug: string,
  licenseId: string
): Promise<{ offer: LicenseOffer; beat: BeatDetail } | null> {
  const beat = await getBeatBySlug(beatSlug);
  if (!beat) return null;
  const offer = beat.licenses.find((license) => license.id === licenseId);
  if (!offer) return null;
  return { offer, beat };
}
