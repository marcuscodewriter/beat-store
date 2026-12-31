import { NextResponse } from "next/server";
import { hashToken } from "@/lib/orders/tokens";
import { rateLimit } from "@/lib/rate-limit";

/**
 * Throttles a download link.
 *
 * A token is 32 random bytes, so this is not about guessing it — it is about a
 * link that has already escaped, by being forwarded or posted somewhere. The
 * use allowance on the token is the real ceiling; this stops that allowance
 * being spent in one automated burst before the buyer notices, and stops a
 * shared link being pointed at storage as a download service.
 *
 * Deliberately loose. A buyer opening an eight-file order clicks eight times in
 * a few seconds, then often takes the zip as well, and none of that should ever
 * be refused.
 *
 * Keyed on the hash, never the token itself, so the secret does not end up in
 * the rate-limit table.
 *
 * Returns a 429 response to send back, or null to carry on.
 */
export async function limitDownloads(token: string, ip: string): Promise<NextResponse | null> {
  const fingerprint = hashToken(token).slice(0, 32);

  const [perToken, perIp] = await Promise.all([
    rateLimit(`download:token:${fingerprint}`, 60, 60 * 1000),
    rateLimit(`download:ip:${ip}`, 120, 60 * 1000),
  ]);

  if (perToken.ok && perIp.ok) return null;

  const wait = Math.max(perToken.retryAfterSeconds, perIp.retryAfterSeconds, 1);
  return NextResponse.json(
    { error: "Too many download requests. Wait a moment and try again." },
    { status: 429, headers: { "retry-after": String(wait) } }
  );
}
