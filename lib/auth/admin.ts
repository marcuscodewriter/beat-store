import { redirect, unstable_rethrow } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";

export type AdminUser = {
  id: string;
  email: string | null;
};

/**
 * Returns the signed-in admin, or null. Authentication alone is not enough:
 * the user must also have a row in public.admins, which is what the RLS
 * policies check too.
 */
export async function getAdminUser(): Promise<AdminUser | null> {
  try {
    const supabase = await createServerSupabase();

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return null;

    const { data: membership } = await supabase
      .from("admins")
      .select("user_id")
      .eq("user_id", user.id)
      .maybeSingle();

    if (!membership) return null;
    return { id: user.id, email: user.email ?? null };
  } catch (cause) {
    // reading cookies throws to tell Next the route is dynamic; swallowing that
    // would let an admin page be prerendered as though nobody were signed in.
    unstable_rethrow(cause);

    // Missing credentials or an unreachable auth service. Failing closed sends
    // the caller to the login screen instead of leaking an error page.
    console.error("Admin check failed", cause);
    return null;
  }
}

/** Guard for admin pages and Server Actions. */
export async function requireAdmin(): Promise<AdminUser> {
  const admin = await getAdminUser();
  if (!admin) redirect("/admin/login");
  return admin;
}

/** Guard for admin Route Handlers, which must not redirect. */
export async function assertAdmin(): Promise<AdminUser | null> {
  return getAdminUser();
}
