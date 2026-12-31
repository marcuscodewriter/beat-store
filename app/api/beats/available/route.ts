import { NextResponse } from "next/server";
import { getAvailableBeatIds } from "@/lib/beats/queries";
import { STARRED_MAX } from "@/lib/starred/limits";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Says which of these beats the store still has.
 *
 * The starred view asks once on open so it can forget beats that have since been
 * deleted or unpublished. Without it a wishlist keeps counting beats nobody can
 * see, and the star in the header stays lit over an empty page.
 *
 * A POST for a read, for the same reason as the starred page itself: a few
 * hundred ids do not fit in a URL. It discloses nothing new — the answer is a
 * subset of what the catalog already serves publicly.
 */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Expected a JSON body." }, { status: 400 });
  }

  const payload = (body ?? {}) as Record<string, unknown>;

  /*
   * Anything that is not a uuid is dropped rather than passed down, where it
   * would fail the cast to uuid[] and take the whole request with it. A caller
   * cannot tell those apart from genuinely missing beats, which is correct: a
   * malformed id is not a beat this store has either.
   */
  const ids = Array.isArray(payload.ids)
    ? [
        ...new Set(
          payload.ids.filter((id): id is string => typeof id === "string" && UUID.test(id))
        ),
      ].slice(0, STARRED_MAX)
    : [];

  if (ids.length === 0) return NextResponse.json({ ids: [] });

  try {
    return NextResponse.json({ ids: await getAvailableBeatIds(ids) });
  } catch (cause) {
    console.error("Beat availability check failed", cause);
    /*
     * A 500 rather than an empty list. The caller deletes whatever is missing
     * from the answer, so answering "none of them" during an outage would wipe
     * somebody's wishlist.
     */
    return NextResponse.json({ error: "Could not check those beats." }, { status: 500 });
  }
}
