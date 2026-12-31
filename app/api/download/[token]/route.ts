import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/service";
import { BUCKETS } from "@/lib/storage/paths";
import { limitDownloads } from "@/lib/orders/download-limit";
import { findFileInOrder, recordDownload, resolveDownloadToken } from "@/lib/orders/tokens";
import { clientIp } from "@/lib/request/client-ip";

const SIGNED_URL_TTL_SECONDS = 60;

const failureMessages: Record<string, { status: number; message: string }> = {
  "not-found": { status: 404, message: "That download link is not valid." },
  expired: { status: 410, message: "That download link has expired." },
  revoked: { status: 410, message: "That download link was revoked." },
  exhausted: { status: 429, message: "That download link has been used too many times." },
  unpaid: { status: 402, message: "Payment for this order has not completed." },
};

/**
 * Releases one purchased file.
 *
 * Deliverables live in a private bucket and are never addressable by URL: the
 * token is checked, the requested path is confirmed to belong to that order, the
 * use is recorded, and only then is the browser redirected to a signed URL that
 * expires in a minute.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;
  const path = new URL(request.url).searchParams.get("file");

  if (!path) {
    return NextResponse.json({ error: "No file requested." }, { status: 400 });
  }

  const limited = await limitDownloads(token, clientIp(request.headers));
  if (limited) return limited;

  const resolved = await resolveDownloadToken(token);
  if (!resolved.ok) {
    const failure = failureMessages[resolved.reason];
    return NextResponse.json({ error: failure.message }, { status: failure.status });
  }

  const match = findFileInOrder(resolved.data, path);
  if (!match) {
    return NextResponse.json({ error: "That file is not part of this order." }, { status: 403 });
  }

  const supabase = createServiceClient();
  const { data, error } = await supabase.storage
    .from(BUCKETS.deliverables)
    .createSignedUrl(match.file.path, SIGNED_URL_TTL_SECONDS);

  if (error || !data?.signedUrl) {
    console.error("Could not sign deliverable", error);
    return NextResponse.json(
      { error: "The file could not be prepared. Please try again." },
      { status: 500 }
    );
  }

  /*
   * The name the buyer's browser saves the file as, appended by hand rather than
   * passed as the client's `download` option.
   *
   * That option is escaped twice on the way out — once into the query string and
   * again when the whole URL is run through encodeURI — so any character that
   * needs escaping arrives at the buyer as its escape code. `[Prod. M3 Beatz]`
   * came through as `%5BProd. M3 Beatz%5D`. Encoding it once here is the whole
   * fix; the signed URL itself is already encoded and is left alone.
   */
  const signedUrl = `${data.signedUrl}&download=${encodeURIComponent(match.file.downloadName)}`;

  // The check at the top of this handler can go stale between two clicks, so
  // the increment is what actually settles who gets the last use. Done after
  // signing so a storage hiccup never costs the buyer a download.
  const spent = await recordDownload({
    tokenId: resolved.data.tokenId,
    orderItemId: match.item.id,
    filePath: match.file.path,
    ip: clientIp(request.headers),
    userAgent: request.headers.get("user-agent"),
  });

  if (!spent) {
    return NextResponse.json({ error: failureMessages.exhausted.message }, { status: 429 });
  }

  return NextResponse.redirect(signedUrl, { status: 302 });
}
