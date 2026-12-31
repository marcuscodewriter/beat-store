import Stripe from "stripe";
import { optionalEnv, requireEnv } from "@/lib/config/env";
import type { PaymentAdapter } from "@/lib/payments/types";

let client: Stripe | null = null;

/**
 * The API version is intentionally not pinned here: the installed SDK pins the
 * version it was generated against, which keeps types and runtime in step.
 */
export function getStripe(): Stripe {
  client ??= new Stripe(requireEnv("STRIPE_SECRET_KEY"));
  return client;
}

export const stripeAdapter: PaymentAdapter = {
  id: "stripe",
  label: "Card, Link, Apple Pay & crypto",
  isConfigured: () => Boolean(optionalEnv("STRIPE_SECRET_KEY")),

  async createCheckout({ orderId, orderNumber, email, items, successUrl, cancelUrl }) {
    const stripe = getStripe();

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      customer_email: email,
      client_reference_id: orderId,
      // Payment methods are whatever is enabled in the Stripe dashboard, so
      // cards, Link, Apple Pay, Google Pay, Cash App Pay and USDC all work
      // without a code change here.
      line_items: items.map((item) => ({
        quantity: 1,
        price_data: {
          currency: item.currency.toLowerCase(),
          unit_amount: item.amountCents,
          product_data: {
            name: item.name,
            ...(item.description ? { description: item.description } : {}),
            // Stripe rejects non-public URLs, so localhost covers are skipped.
            ...(item.imageUrl?.startsWith("https://") ? { images: [item.imageUrl] } : {}),
          },
        },
      })),
      metadata: { orderId, orderNumber },
      payment_intent_data: { metadata: { orderId, orderNumber } },
      success_url: `${successUrl}&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: cancelUrl,
    });

    if (!session.url) throw new Error("Stripe did not return a checkout URL.");
    return { url: session.url, providerRef: session.id };
  },
};
