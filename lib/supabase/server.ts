import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import type { Database } from "@/lib/supabase/database.types";
import { requireEnv } from "@/lib/config/env";

/**
 * Cookie-bound client used for anything that depends on the signed-in admin.
 * Reading cookies makes the caller dynamically rendered, which is why the
 * public catalogue uses createPublicClient() instead.
 */
export async function createServerSupabase() {
  const cookieStore = await cookies();

  return createServerClient<Database>(
    requireEnv("NEXT_PUBLIC_SUPABASE_URL"),
    requireEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY"),
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            for (const { name, value, options } of cookiesToSet) {
              cookieStore.set(name, value, options);
            }
          } catch {
            // Server Components cannot mutate cookies. Session refresh happens
            // in proxy.ts, so it is safe to ignore this here.
          }
        },
      },
    }
  );
}
