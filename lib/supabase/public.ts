import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { requireEnv } from "@/lib/config/env";

/**
 * Anonymous client with no cookie access, for reading the public catalogue.
 *
 * Deliberately separate from the cookie-bound server client: because it never
 * touches request state, pages built on it can still be statically rendered and
 * revalidated instead of being forced dynamic.
 */
export function createPublicClient() {
  return createClient<Database>(
    requireEnv("NEXT_PUBLIC_SUPABASE_URL"),
    requireEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY"),
    {
      auth: { persistSession: false, autoRefreshToken: false },
    }
  );
}
