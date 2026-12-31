/**
 * Who a request appears to come from.
 *
 * Only ever used to spread rate limits and to record which address downloaded a
 * file, never to authorise anything: `x-forwarded-for` is a header, and a header
 * can be written by whoever sent it. Behind a real proxy the left-most entry is
 * the client and the rest are hops, so that is the one taken.
 *
 * Returns "unknown" rather than null, so a request with no discernible address
 * shares one bucket with every other such request instead of skipping the limit.
 */
export function clientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (forwarded) return forwarded;
  return headers.get("x-real-ip")?.trim() || "unknown";
}
