import { NextResponse } from "next/server";
import { z } from "zod";
import { createPendingOrder } from "@/lib/orders/create";
import { getPaymentAdapter } from "@/lib/payments";
import { createServiceClient } from "@/lib/supabase/service";
import { coverUrl } from "@/lib/storage/paths";
import { cartItemsSchema } from "@/lib/cart/schema";
import { TERMS_VERSION } from "@/lib/legal/terms";
import { rateLimit } from "@/lib/rate-limit";
import { clientIp } from "@/lib/request/client-ip";
import { getSiteUrl } from "@/lib/config/env";
import { siteConfig } from "@/lib/config/site";

const bodySchema = z.object({
  items: cartItemsSchema.min(1, "Your cart is empty."),
  email: z.string().trim().toLowerCase().email("Enter a valid email address").max(200),
  name: z.string().trim().max(120).optional(),
  provider: z.enum(["stripe", "paypal"]),
  consent: z.boolean().optional(),
  /**
   * Must be literally true. A checkout that did not tick the box is not a
   * checkout that may proceed, so this is a schema requirement rather than
   * something the handler decides afterwards.
   */
  agreedToTerms: z.literal(true, {
    message: "Agree to the license and terms before paying.",
  }),
  /** Which version of the wording the buyer was actually shown. */
  termsVersion: z.string().trim().min(1).max(40),
  /**
   * Where to send the buyer if they abandon the provider's page. An enum rather
   * than a URL so a crafted request cannot turn the cancel link into an open
   * redirect.
   */
  origin: z.enum(["cart", "beat"]).optional(),
});

export async function POST(request: Request) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Check your details." },
      { status: 400 }
    );
  }

  const { items, email, name, provider, consent, origin, termsVersion } = parsed.data;

  /*
   * A tab left open across a deploy that changed the terms would otherwise
   * record agreement to wording the buyer never saw. Cheaper to ask them to
   * reload than to hold a signature against the wrong document.
   */
  if (termsVersion !== TERMS_VERSION) {
    return NextResponse.json(
      { error: "The terms have been updated. Reload the page and read them before paying." },
      { status: 409 }
    );
  }

  /*
   * Every call here writes a pending order and opens a session with Stripe or
   * PayPal, so an unbounded endpoint is somebody else's bill and a table full of
   * orders that never existed. Generous enough that changing your mind about the
   * payment method several times is never refused.
   */
  const ip = clientIp(request.headers);
  const [perIp, perEmail] = await Promise.all([
    rateLimit(`checkout:ip:${ip}`, 20, 60 * 60 * 1000),
    rateLimit(`checkout:email:${email}`, 15, 60 * 60 * 1000),
  ]);

  if (!perIp.ok || !perEmail.ok) {
    const wait = Math.max(perIp.retryAfterSeconds, perEmail.retryAfterSeconds);
    return NextResponse.json(
      { error: "Too many checkout attempts. Try again shortly." },
      { status: 429, headers: { "retry-after": String(Math.max(wait, 1)) } }
    );
  }

  const adapter = getPaymentAdapter(provider);
  if (!adapter.isConfigured()) {
    return NextResponse.json(
      { error: "That payment method is not available right now." },
      { status: 400 }
    );
  }

  const created = await createPendingOrder({
    items,
    email,
    name: name?.trim() ? name.trim() : null,
    provider,
    acceptance: {
      version: TERMS_VERSION,
      ip,
      userAgent: request.headers.get("user-agent"),
    },
  });

  if (!created.ok) {
    return NextResponse.json({ error: created.error }, { status: 400 });
  }

  const { order } = created;
  const siteUrl = getSiteUrl();
  const successUrl = `${siteUrl}/success?order=${order.id}&provider=${provider}`;

  const single = order.lines.length === 1 ? order.lines[0] : null;
  const cancelUrl =
    origin === "beat" && single
      ? `${siteUrl}/checkout/${single.beatSlug}?cancelled=1`
      : `${siteUrl}/cart?cancelled=1`;

  const supabase = createServiceClient();

  try {
    const session = await adapter.createCheckout({
      orderId: order.id,
      orderNumber: order.orderNumber,
      email,
      items: order.lines.map((line) => ({
        name: `${line.beatTitle} — ${line.licenseName}`,
        description: `${line.licenseName} for “${line.beatTitle}” from ${siteConfig.name}`,
        amountCents: line.amountCents,
        currency: order.currency,
        imageUrl: coverUrl(line.coverPath),
      })),
      amountCents: order.amountCents,
      currency: order.currency,
      successUrl,
      cancelUrl,
    });

    await supabase
      .from("orders")
      .update({ provider_ref: session.providerRef })
      .eq("id", order.id);

    if (consent) {
      await supabase
        .from("subscribers")
        .upsert(
          { email, source: "checkout", marketing_consent: true },
          { onConflict: "email" }
        );
    }

    return NextResponse.json({ url: session.url, orderId: order.id });
  } catch (cause) {
    console.error("Checkout session failed", cause);
    await supabase.from("orders").update({ status: "failed" }).eq("id", order.id);
    return NextResponse.json(
      { error: "The payment provider could not be reached. Please try again." },
      { status: 502 }
    );
  }
}
