import { Readable } from "node:stream";
import { ZipArchive } from "archiver";
import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/service";
import { BUCKETS } from "@/lib/storage/paths";
import { limitDownloads } from "@/lib/orders/download-limit";
import { recordZipDownload, resolveDownloadToken } from "@/lib/orders/tokens";
import { buildZipEntries, zipFilename } from "@/lib/orders/zip";
import { clientIp } from "@/lib/request/client-ip";

/**
 * Longer than the single-file TTL because every object is signed before any
 * bytes are pulled; the whole archive has to be fetched within this window.
 */
const SIGNED_URL_TTL_SECONDS = 60 * 30;

/**
 * Every byte of the archive passes through this function, so a stems-heavy
 * order on a slow connection needs longer than the platform default. 60s is the
 * ceiling on Vercel's Hobby plan; raise it if you move to Pro and buyers on
 * poor connections start seeing truncated archives.
 */
export const maxDuration = 60;

const failureMessages: Record<string, { status: number; message: string }> = {
  "not-found": { status: 404, message: "That download link is not valid." },
  expired: { status: 410, message: "That download link has expired." },
  revoked: { status: 410, message: "That download link was revoked." },
  exhausted: { status: 429, message: "That download link has been used too many times." },
  unpaid: { status: 402, message: "Payment for this order has not completed." },
};

/**
 * Releases every purchased file in one archive.
 *
 * Deliverables are stored uncompressed audio, so the archive is written in
 * store mode: zipping an mp3 or wav saves almost nothing and would cost the
 * buyer a long wait. Files are streamed straight from storage into the response
 * rather than assembled in memory, so a stems-heavy order cannot exhaust the
 * server's heap.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;

  const limited = await limitDownloads(token, clientIp(request.headers));
  if (limited) return limited;

  const resolved = await resolveDownloadToken(token);
  if (!resolved.ok) {
    const failure = failureMessages[resolved.reason];
    return NextResponse.json({ error: failure.message }, { status: failure.status });
  }

  const entries = buildZipEntries(resolved.data);
  if (entries.length === 0) {
    return NextResponse.json({ error: "This order has no files to download." }, { status: 404 });
  }

  const supabase = createServiceClient();

  // Sign and open every file first. fetch() resolves on response headers, so
  // this fails fast with a real status code instead of breaking mid-archive,
  // when the response has already started and the error would land inside a
  // half-written zip.
  const sources: Array<{ zipPath: string; body: ReadableStream<Uint8Array> }> = [];

  try {
    for (const entry of entries) {
      const { data, error } = await supabase.storage
        .from(BUCKETS.deliverables)
        .createSignedUrl(entry.storagePath, SIGNED_URL_TTL_SECONDS);

      if (error || !data?.signedUrl) {
        throw new Error(`could not sign ${entry.storagePath}: ${error?.message ?? "no url"}`);
      }

      const response = await fetch(data.signedUrl);
      if (!response.ok || !response.body) {
        throw new Error(`storage returned ${response.status} for ${entry.storagePath}`);
      }

      sources.push({ zipPath: entry.zipPath, body: response.body });
    }
  } catch (error) {
    console.error("Could not prepare archive", error);
    for (const source of sources) {
      void source.body.cancel().catch(() => {});
    }
    return NextResponse.json(
      { error: "The archive could not be prepared. Please try again." },
      { status: 500 }
    );
  }

  /*
   * The last thing before the response starts, and the only thing that can now
   * refuse it. Spending earlier would cost the buyer a download whenever a file
   * failed to open; spending later would let two simultaneous requests both
   * take the final use.
   */
  const spent = await recordZipDownload({
    tokenId: resolved.data.tokenId,
    files: entries.map((entry) => ({
      orderItemId: entry.orderItemId,
      filePath: entry.storagePath,
    })),
    ip: clientIp(request.headers),
    userAgent: request.headers.get("user-agent"),
  });

  if (!spent) {
    for (const source of sources) void source.body.cancel().catch(() => {});
    return NextResponse.json({ error: failureMessages.exhausted.message }, { status: 429 });
  }

  const archive = new ZipArchive({ store: true });
  archive.on("warning", (error: unknown) => console.error("Archive warning", error));
  archive.on("error", (error: unknown) => console.error("Archive error", error));

  for (const source of sources) {
    // Node's web-stream types are structurally stricter than the DOM ones the
    // fetch body carries; the runtime object is the same.
    archive.append(Readable.fromWeb(source.body as Parameters<typeof Readable.fromWeb>[0]), {
      name: source.zipPath,
    });
  }
  void archive.finalize();

  return new Response(Readable.toWeb(archive) as ReadableStream<Uint8Array>, {
    headers: {
      "content-type": "application/zip",
      "content-disposition": `attachment; filename="${zipFilename(
        resolved.data.order.orderNumber
      )}"`,
      "cache-control": "no-store",
    },
  });
}
