import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import type { Database } from "@/lib/supabase/database.types";

const LOGIN_PATH = "/admin/login";

/**
 * Refreshes the Supabase session cookie on every request and keeps everyone but
 * store admins out of /admin.
 *
 * Still not the security boundary — the admin layout, every server action and
 * every admin route handler verify membership for themselves, and RLS refuses
 * the data regardless. What this adds is that a signed-in visitor who is not an
 * admin never reaches the dashboard's own code, so the attack surface behind the
 * login screen is only ever exposed to accounts that belong there.
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const { pathname } = request.nextUrl;
  const isAdminArea = pathname === "/admin" || pathname.startsWith("/admin/");
  const isLoginPage = pathname === LOGIN_PATH;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  // Before Supabase is configured there is no session to refresh. Public pages
  // still render (they show setup guidance); the dashboard stays shut.
  if (!url || !anonKey) {
    return isAdminArea && !isLoginPage ? redirectToLogin(request) : response;
  }

  const supabase = createServerClient<Database>(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
        // Responses that set auth cookies must never be cached by a CDN.
        for (const [key, value] of Object.entries(headers ?? {})) {
          response.headers.set(key, value);
        }
      },
    },
  });

  // An unreachable auth service must not take the storefront down with it, so
  // a failed lookup is treated as "signed out" — which still locks /admin.
  let user = null;
  try {
    const { data } = await supabase.auth.getUser();
    user = data.user;
  } catch (cause) {
    console.error("Session refresh failed", cause);
  }

  /*
   * Only asked for inside /admin, so an ordinary page view still costs one
   * round trip rather than two. The query runs as the signed-in user against a
   * policy that only exposes their own row, so a session that is not an admin
   * cannot learn who is.
   */
  let isAdmin = false;
  if (user && isAdminArea) {
    try {
      const { data: membership } = await supabase
        .from("admins")
        .select("user_id")
        .eq("user_id", user.id)
        .maybeSingle();
      isAdmin = Boolean(membership);
    } catch (cause) {
      console.error("Admin membership check failed", cause);
    }
  }

  if (isAdminArea && !isLoginPage && !isAdmin) {
    return redirectToLogin(request);
  }

  /*
   * Deliberately `isAdmin` and not `user`: bouncing a signed-in non-admin to the
   * dashboard sends them somewhere that will only bounce them back here, and the
   * two redirects chase each other until the browser gives up.
   */
  if (isLoginPage && isAdmin) {
    const target = request.nextUrl.clone();
    target.pathname = "/admin";
    target.search = "";
    return NextResponse.redirect(target);
  }

  return response;
}

function redirectToLogin(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const target = request.nextUrl.clone();
  target.pathname = LOGIN_PATH;
  target.search = "";
  if (pathname !== "/admin") {
    target.searchParams.set("next", `${pathname}${search}`);
  }
  return NextResponse.redirect(target);
}
