"use server";

import type { Route } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { rateLimit } from "@/lib/rate-limit";
import { clientIp } from "@/lib/request/client-ip";
import { createServerSupabase } from "@/lib/supabase/server";

const credentialsSchema = z.object({
  email: z.string().trim().min(1, "Enter your email").email("Enter a valid email"),
  password: z.string().min(1, "Enter your password"),
});

/** `email` is echoed back so a failed attempt does not clear the field. */
export type LoginState = { error?: string; email?: string };

/** Only same-origin admin paths may be used as a post-login destination. */
function safeRedirectTarget(value: FormDataEntryValue | null): Route {
  if (typeof value !== "string") return "/admin";
  if (!value.startsWith("/admin") || value.startsWith("/admin/login")) return "/admin";
  // Validated above; the exact path is not statically known.
  return value as Route;
}

export async function signInAction(
  _previous: LoginState,
  formData: FormData
): Promise<LoginState> {
  const rawEmail = formData.get("email");
  const submittedEmail = typeof rawEmail === "string" ? rawEmail : "";

  const parsed = credentialsSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Check your details and try again",
      email: submittedEmail,
    };
  }

  /*
   * This is the door to the whole store, guarded by one password. Both limits
   * fail closed: with nothing else in the way, the counter being unreadable must
   * not read as permission to keep guessing.
   *
   * The per-address limit is the loose one, so a shared network or a phone
   * changing towers is not locked out by somebody else's typo; the per-account
   * limit is what actually blunts a guessing run.
   */
  const ip = clientIp(await headers());
  const [perIp, perEmail] = await Promise.all([
    rateLimit(`login:ip:${ip}`, 20, 15 * 60 * 1000, { failClosed: true }),
    rateLimit(`login:email:${parsed.data.email}`, 8, 15 * 60 * 1000, { failClosed: true }),
  ]);

  if (!perIp.ok || !perEmail.ok) {
    const wait = Math.max(perIp.retryAfterSeconds, perEmail.retryAfterSeconds);
    return {
      error: `Too many attempts. Try again in ${Math.max(Math.ceil(wait / 60), 1)} minute(s).`,
      email: submittedEmail,
    };
  }

  let supabase;
  try {
    supabase = await createServerSupabase();
  } catch (cause) {
    console.error("Sign-in unavailable", cause);
    return {
      error: "Sign-in is unavailable: Supabase is not configured.",
      email: submittedEmail,
    };
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error || !data.user) {
    return { error: "Those credentials did not work.", email: submittedEmail };
  }

  const { data: membership } = await supabase
    .from("admins")
    .select("user_id")
    .eq("user_id", data.user.id)
    .maybeSingle();

  if (!membership) {
    // Authenticated but not an admin: drop the session again.
    await supabase.auth.signOut();
    return { error: "This account does not have store access.", email: submittedEmail };
  }

  redirect(safeRedirectTarget(formData.get("next")));
}

export async function signOutAction() {
  const supabase = await createServerSupabase();
  await supabase.auth.signOut();
  redirect("/admin/login");
}
