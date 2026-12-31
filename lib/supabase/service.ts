import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { requireEnv } from "@/lib/config/env";

/**
 * Service-role client. Bypasses RLS, so it must only ever be constructed inside
 * Route Handlers, Server Actions or other server-only modules: orders, download
 * tokens and private storage objects are all reached through this.
 */
export function createServiceClient() {
  return createClient<Database>(
    requireEnv("NEXT_PUBLIC_SUPABASE_URL"),
    requireEnv("SUPABASE_SERVICE_ROLE_KEY"),
    {
      auth: { persistSession: false, autoRefreshToken: false },
    }
  );
}
