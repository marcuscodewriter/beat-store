import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { getStripe } from "@/lib/payments/stripe";
import { disputeOrder, fulfillOrder, refundOrder } from "@/lib/orders/fulfill";
import {
  claimWebhookEvent,
  finishWebhookEvent,
  releaseWebhookEvent,
} from "@/lib/orders/webhook-log";
import { createServiceClient } from "@/lib/supabase/service";
import { optionalEnv } from "@/lib/config/env";

/**
 * Stripe webhook. This is the only thing that marks a Stripe order paid — the
 * success page never grants access on its own, because a visitor can navigate
 * there without paying.
 */
export async function POST(request: Request) {
  const secret = optionalEnv("STRIPE_WEBHOOK_SECRET");
  if (!secret) {
    return NextResponse.json({ error: "Webhook secret not configured" }, { status: 500 });
  }

  const signature = request.headers.get("stripe-signature");
  if (!signature) {
    return NextResponse.json({ error: "Missing signature" }, { status: 400 });
  }

  // The raw body is required: any parsing would invalidate the signature.
  const rawBody = await request.text();

  let event: Stripe.Event;
  try {
    event = getStripe().webhooks.constructEvent(rawBody, signature, secret);
  } catch (cause) {
    console.error("Stripe signature verification failed", cause);
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  const { claimed } = await claimWebhookEvent({
    provider: "stripe",
    eventId: event.id,
    eventType: event.type,
  });

  // Already handled by an earlier delivery of the same event.
  if (!claimed) return NextResponse.json({ received: true, duplicate: true });

  try {
    await handleEvent(event);
    await finishWebhookEvent("stripe", event.id);
    return NextResponse.json({ received: true });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "Unknown error";
    console.error(`Stripe webhook ${event.type} failed`, cause);
    // Drop the claim so Stripe's retry gets another chance.
    await releaseWebhookEvent("stripe", event.id);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

async function handleEvent(event: Stripe.Event) {
  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded": {
      const session = event.data.object as Stripe.Checkout.Session;
      const orderId = session.metadata?.orderId ?? session.client_reference_id;
      if (!orderId) throw new Error("Checkout session had no orderId in metadata");

      // Asynchronous methods (some bank debits) complete later.
      if (session.payment_status === "unpaid") return;

      const result = await fulfillOrder(orderId, {
        providerPaymentId:
          typeof session.payment_intent === "string"
            ? session.payment_intent
            : session.payment_intent?.id ?? null,
        buyerCountry: session.customer_details?.address?.country ?? null,
        paid: { amountCents: session.amount_total, currency: session.currency },
      });

      if (result.status === "error") throw new Error(result.error ?? "Fulfillment failed");
      return;
    }

    // A delayed method (bank debit, some crypto settlements) never cleared.
    case "checkout.session.async_payment_failed":
    case "checkout.session.expired": {
      const session = event.data.object as Stripe.Checkout.Session;
      const orderId = session.metadata?.orderId ?? session.client_reference_id;
      if (!orderId) return;
      const supabase = createServiceClient();
      await supabase
        .from("orders")
        .update({ status: event.type === "checkout.session.expired" ? "expired" : "failed" })
        .eq("id", orderId)
        .eq("status", "pending");
      return;
    }

    /*
     * A cardholder has challenged the charge. Stripe will ask for evidence and
     * may take the money back, so access stops now rather than when the outcome
     * lands days later.
     */
    case "charge.dispute.created": {
      const dispute = event.data.object as Stripe.Dispute;
      const orderId = await orderIdForCharge(dispute.charge, dispute.payment_intent);
      if (orderId) await disputeOrder(orderId);
      return;
    }

    case "charge.refunded": {
      const charge = event.data.object as Stripe.Charge;
      const orderId =
        charge.metadata?.orderId ?? (await orderIdForCharge(charge.id, charge.payment_intent));
      if (orderId) await refundOrder(orderId);
      return;
    }

    default:
      return;
  }
}

/**
 * Finds the order behind a charge-level event.
 *
 * Fulfilment stores the payment intent as the order's payment id, so that is the
 * first thing to match; the charge id is tried as well because disputes are
 * raised against a charge and an order fulfilled by some other route may have
 * been stamped with that instead.
 */
async function orderIdForCharge(
  charge: string | Stripe.Charge | null,
  paymentIntent: string | Stripe.PaymentIntent | null
): Promise<string | null> {
  const references = [
    typeof paymentIntent === "string" ? paymentIntent : paymentIntent?.id,
    typeof charge === "string" ? charge : charge?.id,
  ].filter((value): value is string => Boolean(value));

  if (references.length === 0) return null;

  const supabase = createServiceClient();
  const { data: order } = await supabase
    .from("orders")
    .select("id")
    .eq("provider", "stripe")
    .in("provider_payment_id", references)
    .maybeSingle();

  return order?.id ?? null;
}
