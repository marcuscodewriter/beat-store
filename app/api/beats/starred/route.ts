import { NextResponse } from "next/server";
import { browseBeats, CATALOG_PAGE_SIZE, parseSort } from "@/lib/beats/queries";
import { STARRED_MAX } from "@/lib/starred/limits";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Serves one page of a visitor's starred beats.
 *
 * The list itself lives in their browser, so it has to be sent up to be searched
 * and paged. Doing that here rather than filtering in the browser means the
 * starred view gets the same full-text search, tag filtering, ordering and
 * paging as the catalogue instead of a weaker copy of them.
 *
 * A POST for a read, because a few hundred beat ids do not fit in a URL. It
 * discloses nothing that the catalogue does not already serve publicly: the ids
 * only narrow which published beats come back.
 */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Expected a JSON body." }, { status: 400 });
  }

  const payload = (body ?? {}) as Record<string, unknown>;

  const ids = Array.isArray(payload.ids)
    ? [
        ...new Set(
          payload.ids.filter((id): id is string => typeof id === "string" && UUID.test(id))
        ),
      ].slice(0, STARRED_MAX)
    : [];

  // Nothing starred is a legitimate answer, not an error, and needs no query.
  if (ids.length === 0) {
    return NextResponse.json({ beats: [], total: 0, nextOffset: null });
  }

  const tags = Array.isArray(payload.tags)
    ? payload.tags
        .filter((slug): slug is string => typeof slug === "string")
        .map((slug) => slug.trim())
        .filter(Boolean)
        .slice(0, 12)
    : [];

  const keys = Array.isArray(payload.keys)
    ? payload.keys
        .filter((key): key is string => typeof key === "string")
        .map((key) => key.trim())
        .filter(Boolean)
        .slice(0, 24)
    : [];

  const offset = typeof payload.offset === "number" ? Math.max(0, payload.offset) : 0;

  // An unusable bound is no bound, the same as the box having been left empty.
  const bpm = (value: unknown) =>
    typeof value === "number" && Number.isFinite(value) ? value : null;

  try {
    const page = await browseBeats({
      ids,
      search: typeof payload.q === "string" ? payload.q : "",
      tags,
      keys,
      bpmMin: bpm(payload.bpmMin),
      bpmMax: bpm(payload.bpmMax),
      sort: parseSort(typeof payload.sort === "string" ? payload.sort : null),
      offset,
      limit: CATALOG_PAGE_SIZE,
      // Bounded: it only ever seeds a hash, but it arrives from the request.
      seed: typeof payload.seed === "string" ? payload.seed.slice(0, 40) : undefined,
    });

    return NextResponse.json(page);
  } catch (cause) {
    console.error("Starred page failed", cause);
    return NextResponse.json({ error: "Could not load your starred beats." }, { status: 500 });
  }
}
