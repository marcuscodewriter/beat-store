import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { optionalEnv } from "@/lib/config/env";
import { pruneOrphanUploads } from "@/lib/maintenance/orphan-uploads";

/** Listing and deleting across three buckets is slow but bounded. */
export const maxDuration = 60;

function authorised(request: Request) {
  const expected = optionalEnv("MAINTENANCE_SECRET");
  if (!expected) return false;

  const offered = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";

  // Same-length buffers are required, and comparing lengths first would leak
  // the secret's length.
  const a = Buffer.from(offered.padEnd(expected.length).slice(0, expected.length));
  const b = Buffer.from(expected);
  return timingSafeEqual(a, b) && offered.length === expected.length;
}

/**
 * Sweeps uploads that no beat claims.
 *
 * Called on a schedule by pg_cron in the database, which is the only clock this
 * project has; it can also be run by hand with `npm run prune-uploads`. Deletes
 * nothing unless asked: a dry run reports what would go, which is what makes it
 * safe to point a cron at.
 */
export async function POST(request: Request) {
  if (!authorised(request)) {
    return NextResponse.json({ error: "Not authorized" }, { status: 401 });
  }

  const dryRun = new URL(request.url).searchParams.get("delete") !== "1";

  try {
    const result = await pruneOrphanUploads({ dryRun });

    // Worth a log line either way: this is the only trace a scheduled run
    // leaves behind.
    console.log(
      `prune-uploads: ${dryRun ? "would remove" : "removed"} ${result.files} file(s) in ${
        result.folders
      } folder(s)${result.truncated ? ", more remain" : ""}`
    );

    return NextResponse.json(result);
  } catch (cause) {
    console.error("prune-uploads failed", cause);
    return NextResponse.json({ error: "Sweep failed." }, { status: 500 });
  }
}
