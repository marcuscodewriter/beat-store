import { NextResponse } from "next/server";
import {
  capturePayPalOrder,
  payPalMinorUnits,
  verifyPayPalWebhook,
} from "@/lib/payments/paypal";
import { disputeOrder, fulfillOrder, refundOrder } from "@/lib/orders/fulfill";
import {
  claimWebhookEvent,
  finishWebhookEvent,
  releaseWebhookEvent,
} from "@/lib/orders/webhook-log";
import { createServiceClient } from "@/lib/supabase/service";
import { optionalEnv } from "@/lib/config/env";

type PayPalMoney = { currency_code?: string; value?: string };

type PayPalEvent = {
  id?: string;
  event_type?: string;
  resource?: {
    id?: string;
    custom_id?: string;
    status?: string;
    amount?: PayPalMoney;
    supplementary_data?: { related_ids?: { order_id?: string } };
    purchase_units?: Array<{ custom_id?: string; amount?: PayPalMoney }>;
    /** Dispute events describe the transactions being challenged, not an order. */
    disputed_transactions?: Array<{ seller_transaction_id?: string; custom?: string }>;
  };
};

/**
 * PayPal webhook. Acts as the safety net behind the capture performed when the
 * buyer returns to the site: whichever path runs first fulfils the order, and
 * fulfilOrder is idempotent so the other one is a no-op.
 */
export async function POST(request: Request) {
  if (!optionalEnv("PAYPAL_WEBHOOK_ID")) {
    return NextResponse.json({ error: "PayPal webhook not configured" }, { status: 500 });
  }

  const rawBody = await request.text();

  const verified = await verifyPayPalWebhook(request.headers, rawBody).catch(() => false);
  if (!verified) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  const event = JSON.parse(rawBody) as PayPalEvent;
  const eventId = event.id;
  const eventType = event.event_type ?? "unknown";
  if (!eventId) {
    return NextResponse.json({ error: "Event had no id" }, { status: 400 });
  }

  const { claimed } = await claimWebhookEvent({
    provider: "paypal",
    eventId,
    eventType,
  });
  if (!claimed) return NextResponse.json({ received: true, duplicate: true });

  try {
    await handleEvent(eventType, event);
    await finishWebhookEvent("paypal", eventId);
    return NextResponse.json({ received: true });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "Unknown error";
    console.error(`PayPal webhook ${eventType} failed`, cause);
    await releaseWebhookEvent("paypal", eventId);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/** The order id travels as custom_id; fall back to the stored provider_ref. */
async function resolveOrderId(event: PayPalEvent): Promise<string | null> {
  const resource = event.resource;
  const direct = resource?.custom_id ?? resource?.purchase_units?.[0]?.custom_id;
  if (direct) return direct;

  const providerRef =
    resource?.supplementary_data?.related_ids?.order_id ?? resource?.id ?? null;
  if (!providerRef) return null;

  const supabase = createServiceClient();
  const { data } = await supabase
    .from("orders")
    .select("id")
    .eq("provider", "paypal")
    .eq("provider_ref", providerRef)
    .maybeSingle();

  return data?.id ?? null;
}

/**
 * A dispute names the capture being challenged rather than the order, so it is
 * matched on the capture id stored when the payment was fulfilled.
 */
async function resolveDisputedOrderId(event: PayPalEvent): Promise<string | null> {
  const transactions = event.resource?.disputed_transactions ?? [];

  const direct = transactions.map((entry) => entry.custom).find(Boolean);
  if (direct) return direct;

  const captureIds = transactions
    .map((entry) => entry.seller_transaction_id)
    .filter((id): id is string => Boolean(id));

  if (captureIds.length === 0) return null;

  const supabase = createServiceClient();
  const { data } = await supabase
    .from("orders")
    .select("id")
    .eq("provider", "paypal")
    .in("provider_payment_id", captureIds)
    .maybeSingle();

  return data?.id ?? null;
}

async function handleEvent(eventType: string, event: PayPalEvent) {
  switch (eventType) {
    case "CHECKOUT.ORDER.APPROVED": {
      const providerRef = event.resource?.id;
      const orderId = await resolveOrderId(event);
      if (!providerRef || !orderId) throw new Error("Approved order could not be matched");

      const capture = await capturePayPalOrder(providerRef);
      if (!capture.completed) return;

      // PayPal was told which order it was collecting for; if what comes back
      // names a different one, this confirmation is not evidence for this order.
      if (capture.customId && capture.customId !== orderId) {
        throw new Error("Approved PayPal order names a different order");
      }

      const result = await fulfillOrder(orderId, {
        providerPaymentId: capture.captureId,
        paid: { amountCents: capture.amountCents, currency: capture.currency },
      });
      if (result.status === "error") throw new Error(result.error ?? "Fulfillment failed");
      return;
    }

    case "PAYMENT.CAPTURE.COMPLETED": {
      const orderId = await resolveOrderId(event);
      if (!orderId) throw new Error("Capture could not be matched to an order");

      const money = event.resource?.amount ?? event.resource?.purchase_units?.[0]?.amount;

      const result = await fulfillOrder(orderId, {
        providerPaymentId: event.resource?.id ?? null,
        paid: {
          amountCents: payPalMinorUnits(money),
          currency: money?.currency_code ?? null,
        },
      });
      if (result.status === "error") throw new Error(result.error ?? "Fulfillment failed");
      return;
    }

    case "PAYMENT.CAPTURE.REFUNDED":
    case "PAYMENT.CAPTURE.REVERSED": {
      const orderId = await resolveOrderId(event);
      if (orderId) await refundOrder(orderId);
      return;
    }

    /*
     * A buyer has opened a case. PayPal may hold or take the funds while it is
     * decided, so downloads stop now; the order is not treated as refunded,
     * because the case may still be resolved in the store's favour.
     */
    case "CUSTOMER.DISPUTE.CREATED": {
      const orderId = await resolveDisputedOrderId(event);
      if (orderId) await disputeOrder(orderId);
      return;
    }

    case "PAYMENT.CAPTURE.DENIED": {
      const orderId = await resolveOrderId(event);
      if (!orderId) return;
      const supabase = createServiceClient();
      await supabase
        .from("orders")
        .update({ status: "failed" })
        .eq("id", orderId)
        .eq("status", "pending");
      return;
    }

    default:
      return;
  }
}
