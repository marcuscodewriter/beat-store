"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { absoluteUrl, downloadConfig } from "@/lib/config/env";
import { sendRecoveryEmail } from "@/lib/email/recovery";
import { getPaidOrdersForEmail } from "@/lib/orders/queries";
import { mintDownloadToken } from "@/lib/orders/tokens";
import { rateLimit } from "@/lib/rate-limit";
import { clientIp } from "@/lib/request/client-ip";

const schema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
});

export type LookupState = { status: "idle" | "sent" | "error"; message: string };

/**
 * Answers identically whether or not the address has orders, so the form cannot
 * be used to find out who bought what.
 */
const NEUTRAL_REPLY =
  "If that address has any completed orders, fresh download links are on their way. Check your spam folder if it does not show up in a couple of minutes.";

export async function requestDownloadLinks(
  _prev: LookupState,
  formData: FormData
): Promise<LookupState> {
  const parsed = schema.safeParse({ email: formData.get("email") });
  if (!parsed.success) {
    return { status: "error", message: parsed.error.issues[0].message };
  }

  const { email } = parsed.data;
  const ip = clientIp(await headers());

  /*
   * Fails closed: this form emails download links to whoever asks, and the limit
   * is the only thing stopping it being walked through an address list. An
   * outage making it briefly unavailable is the better failure.
   */
  const [perEmail, perIp] = await Promise.all([
    rateLimit(`lookup:email:${email}`, 3, 15 * 60 * 1000, { failClosed: true }),
    rateLimit(`lookup:ip:${ip}`, 10, 60 * 60 * 1000, { failClosed: true }),
  ]);

  if (!perEmail.ok || !perIp.ok) {
    const wait = Math.max(perEmail.retryAfterSeconds, perIp.retryAfterSeconds);
    return {
      status: "error",
      message: `Too many requests. Try again in ${Math.ceil(wait / 60)} minute(s).`,
    };
  }

  try {
    const orders = await getPaidOrdersForEmail(email);

    if (orders.length) {
      const recent = orders.slice(0, 10);
      const expiresAt = new Date(
        Date.now() + downloadConfig.ttlHours * 60 * 60 * 1000
      ).toISOString();

      const links = [];
      for (const order of recent) {
        // A recovery link supersedes any earlier one nobody has clicked, so
        // repeated requests do not leave a trail of live links behind.
        const token = await mintDownloadToken(order.id, { replaceUnused: true });
        links.push({
          orderNumber: order.orderNumber,
          titles: order.items.map((item) => item.beatTitle),
          downloadUrl: absoluteUrl(`/download/${token}`),
          expiresAt,
        });
      }

      await sendRecoveryEmail({ to: email, orders: links });
    }

    return { status: "sent", message: NEUTRAL_REPLY };
  } catch (error) {
    console.error("Download recovery failed", error);
    return {
      status: "error",
      message: "Something went wrong on our side. Try again in a minute.",
    };
  }
}
