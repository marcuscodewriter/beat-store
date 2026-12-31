import { cookies } from "next/headers";
import { z } from "zod";

export const BUYER_EMAIL_COOKIE = "mb_buyer_email";
export const BUYER_NAME_COOKIE = "mb_buyer_name";

/** Long enough that an occasional buyer is still remembered next time. */
export const BUYER_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;

export const buyerEmailSchema = z.string().trim().toLowerCase().email().max(200);

/** Names go on a license, so anything with control characters is not one. */
export const buyerNameSchema = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .regex(/^[^\p{Cc}\p{Cf}]+$/u);

export type RememberedBuyer = {
  email: string;
  name: string;
};

/**
 * The details a returning buyer last completed a purchase with.
 *
 * Written only after an order is confirmed, and http-only so they are not
 * sitting in `document.cookie` for any script on the page to read. Anything
 * unparseable is treated as absent rather than trusted into the form.
 */
export async function readRememberedBuyer(): Promise<RememberedBuyer> {
  const store = await cookies();

  const email = buyerEmailSchema.safeParse(store.get(BUYER_EMAIL_COOKIE)?.value ?? "");
  const name = buyerNameSchema.safeParse(store.get(BUYER_NAME_COOKIE)?.value ?? "");

  return {
    email: email.success ? email.data : "",
    name: name.success ? name.data : "",
  };
}
