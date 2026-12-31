import type { CatalogPage, CatalogSort } from "@/lib/types";

/** What the grid is currently asking the catalogue for. */
export type CatalogFilters = {
  query: string;
  tags: string[];
  sort: CatalogSort;
  /** Only meaningful when `sort` is "shuffle". */
  seed?: string;
  /** Inclusive tempo bounds; either end stands on its own. */
  bpmMin?: number | null;
  bpmMax?: number | null;
  /** Keys to accept. Empty means any, including beats with none recorded. */
  keys?: string[];
};

/**
 * One question for the catalogue, filters and scope together.
 *
 * `ids` narrows the search to a given set of beats, in the order given, which is
 * how the starred view searches and pages a list the database has never been
 * told about. Left off, the whole published catalogue is in scope.
 */
export type CatalogRequest = {
  filters: CatalogFilters;
  ids?: string[];
};

/**
 * Identifies a set of results, so a page that arrives late can be recognised as
 * belonging to a question the visitor has already moved on from.
 */
export function catalogRequestKey({ filters, ids }: CatalogRequest) {
  const { query, tags, sort, seed, bpmMin, bpmMax, keys } = filters;
  // The seed only counts while shuffling, matching what the request varies on.
  const mix = sort === "shuffle" ? (seed ?? "") : "";
  const scope = ids ? ids.join(",") : "all";
  // An absent bound and an empty list read the same as no filter, so a request
  // built either way keys the same and does not look like a new question.
  const tempo = `${bpmMin ?? ""}:${bpmMax ?? ""}`;
  const pitch = [...(keys ?? [])]
    .map((key) => key.trim().toLowerCase())
    .sort()
    .join(",");

  return [
    query.trim().toLowerCase(),
    [...tags].sort().join(","),
    sort,
    mix,
    scope,
    tempo,
    pitch,
  ].join("|");
}

/**
 * Fetches one page of results.
 *
 * Shared by the grid and the player: the player continues the same question to
 * keep a queue going past the beats on screen, and a second implementation of
 * this would eventually disagree with the first about what the visitor is
 * looking at. A starred list is posted rather than put in a query string, since
 * a few hundred ids do not fit in a URL.
 */
export async function fetchCatalogPage(
  request: CatalogRequest,
  offset: number,
  signal?: AbortSignal
): Promise<CatalogPage> {
  const { filters, ids } = request;

  const response = ids
    ? await fetch("/api/beats/starred", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ids,
          q: filters.query.trim() || undefined,
          tags: filters.tags.length ? filters.tags : undefined,
          sort: filters.sort,
          seed: filters.sort === "shuffle" ? filters.seed : undefined,
          bpmMin: filters.bpmMin ?? undefined,
          bpmMax: filters.bpmMax ?? undefined,
          keys: filters.keys?.length ? filters.keys : undefined,
          offset,
        }),
        signal,
      })
    : await fetch(catalogPageUrl(filters, offset), { signal });

  if (!response.ok) throw new Error(String(response.status));
  return (await response.json()) as CatalogPage;
}

/** Where one page of the open catalogue lives. */
function catalogPageUrl(
  { query, tags, sort, seed, bpmMin, bpmMax, keys }: CatalogFilters,
  offset: number
) {
  const params = new URLSearchParams();
  if (query.trim()) params.set("q", query.trim());
  if (tags.length) params.set("tags", tags.join(","));
  params.set("sort", sort);
  if (sort === "shuffle" && seed) params.set("seed", seed);
  if (typeof bpmMin === "number") params.set("bpmMin", String(bpmMin));
  if (typeof bpmMax === "number") params.set("bpmMax", String(bpmMax));
  // Repeated rather than comma-joined like the tags: a tag is a slug and cannot
  // contain the separator, but a key is whatever was typed into the admin form.
  for (const key of keys ?? []) params.append("key", key);
  if (offset) params.set("offset", String(offset));
  return `/api/beats?${params}`;
}
