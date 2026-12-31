"use server";

import { cookies } from "next/headers";
import {
  BUYER_EMAIL_COOKIE,
  BUYER_MAX_AGE_SECONDS,
  BUYER_NAME_COOKIE,
  buyerEmailSchema,
  buyerNameSchema,
} from "@/lib/checkout/buyer";

/**
 * Remembers the details a purchase was completed with so the next checkout is
 * mostly filled in already.
 *
 * Neither value is privileged — they only prefill editable fields — so it is
 * enough that they parse and stay on this site.
 */
export async function rememberBuyer(email: string, name: string): Promise<void> {
  const store = await cookies();

  const options = {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: BUYER_MAX_AGE_SECONDS,
  } as const;

  const parsedEmail = buyerEmailSchema.safeParse(email);
  if (parsedEmail.success) store.set(BUYER_EMAIL_COOKIE, parsedEmail.data, options);

  const parsedName = buyerNameSchema.safeParse(name);
  if (parsedName.success) store.set(BUYER_NAME_COOKIE, parsedName.data, options);
}
