import { NextResponse } from "next/server";
import { browseBeats, CATALOG_PAGE_SIZE, parseSort } from "@/lib/beats/queries";

/**
 * Serves one page of the catalogue.
 *
 * The grid fetches from here instead of navigating, for one reason: a navigation
 * would tear down the player and stop whatever is playing. Searching, filtering
 * and paging all happen without interrupting the track.
 *
 * Uncached, because the filters live in the query string and reading them opts
 * the route into dynamic rendering anyway. The first page of the unfiltered grid
 * — the one nearly everybody sees — is served from the statically rendered home
 * page instead, so this is only reached once somebody starts searching or
 * scrolling.
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;

  const tags = (params.get("tags") ?? "")
    .split(",")
    .map((slug) => slug.trim())
    .filter(Boolean)
    // A caller can only usefully combine a handful; the cap keeps a hand-made
    // URL from turning into an unbounded query.
    .slice(0, 12);

  const keys = params
    .getAll("key")
    .map((key) => key.trim())
    .filter(Boolean)
    .slice(0, 24);

  const offset = Number.parseInt(params.get("offset") ?? "0", 10);

  // An unreadable bound is no bound, which is the same as the visitor having
  // left that box empty. browseBeats clamps whatever does parse.
  const bpm = (name: string) => {
    const value = Number.parseInt(params.get(name) ?? "", 10);
    return Number.isFinite(value) ? value : null;
  };

  try {
    const page = await browseBeats({
      search: params.get("q") ?? "",
      tags,
      keys,
      bpmMin: bpm("bpmMin"),
      bpmMax: bpm("bpmMax"),
      sort: parseSort(params.get("sort")),
      offset: Number.isFinite(offset) ? offset : 0,
      limit: CATALOG_PAGE_SIZE,
      // Bounded: it only ever seeds a hash, but it arrives from the query string.
      seed: (params.get("seed") ?? "").slice(0, 40),
    });

    return NextResponse.json(page);
  } catch (cause) {
    console.error("Catalogue page failed", cause);
    return NextResponse.json({ error: "Could not load beats right now." }, { status: 500 });
  }
}
