import { createServiceClient } from "@/lib/supabase/service";

export type RateLimitResult = { ok: boolean; retryAfterSeconds: number };

export type RateLimitOptions = {
  /**
   * Refuse rather than allow when the counter itself cannot be read.
   *
   * The default is to allow, because a database that cannot count is a database
   * that cannot serve the page either, and refusing a buyer their own download
   * links over an unrelated outage is worse than letting a limit slip. That
   * reasoning inverts where the limit is the only thing standing between an
   * attacker and unlimited attempts — a password guess, say — so those callers
   * ask to fail closed and accept being unavailable instead.
   */
  failClosed?: boolean;
};

/**
 * Fixed-window limiter shared by every server instance.
 *
 * The counters live in Postgres rather than in memory because serverless runs
 * many copies of this process: an in-memory map would give each one its own
 * allowance, so a limit of three would really be three per instance.
 */
export async function rateLimit(
  key: string,
  limit: number,
  windowMs: number,
  options: RateLimitOptions = {}
): Promise<RateLimitResult> {
  const supabase = createServiceClient();

  const { data, error } = await supabase.rpc("check_rate_limit", {
    target_key: key,
    max_hits: limit,
    window_seconds: Math.ceil(windowMs / 1000),
  });

  const unknown: RateLimitResult = options.failClosed
    ? { ok: false, retryAfterSeconds: 60 }
    : { ok: true, retryAfterSeconds: 0 };

  if (error) {
    console.error("Rate limit check failed", error);
    return unknown;
  }

  const row = data?.[0];
  if (!row) return unknown;

  return { ok: row.allowed, retryAfterSeconds: row.retry_after_seconds };
}
