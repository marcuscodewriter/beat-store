import { createServiceClient } from "@/lib/supabase/service";
import { mintDownloadToken } from "@/lib/orders/tokens";
import { sendDeliveryEmail } from "@/lib/email/delivery";
import { parseFileSnapshots } from "@/lib/beats/mappers";
import { absoluteUrl } from "@/lib/config/env";

export type FulfillOptions = {
  providerPaymentId?: string | null;
  buyerCountry?: string | null;
  /** Sends a fresh link for an order that was already delivered. */
  resend?: boolean;
  /**
   * What the provider says actually cleared, checked against the order before
   * anything is delivered.
   *
   * Prices are already resolved server-side at checkout, so this should never
   * disagree — which is exactly why a disagreement is worth refusing rather than
   * reconciling. It catches a tampered or replayed confirmation, a partial
   * capture, and the currency being switched somewhere in the middle.
   */
  paid?: { amountCents: number | null; currency: string | null } | null;
};

export type FulfillResult = {
  status: "fulfilled" | "already-fulfilled" | "not-found" | "error";
  downloadUrl?: string;
  emailed?: boolean;
  error?: string;
};

/**
 * The single place an order becomes paid and delivered.
 *
 * Safe to call repeatedly: Stripe and PayPal both retry webhooks, PayPal is
 * additionally captured from the return page, and the admin can trigger a
 * resend. An order that is already delivered is left alone unless `resend` is
 * set, so a buyer never receives duplicate emails.
 */
export async function fulfillOrder(
  orderId: string,
  options: FulfillOptions = {}
): Promise<FulfillResult> {
  const supabase = createServiceClient();

  const { data: order } = await supabase
    .from("orders")
    .select("*")
    .eq("id", orderId)
    .maybeSingle();

  if (!order) return { status: "not-found" };

  const alreadyDelivered = order.status === "paid" && Boolean(order.delivered_at);
  if (alreadyDelivered && !options.resend) {
    return { status: "already-fulfilled" };
  }

  const { data: itemRows } = await supabase
    .from("order_items")
    .select("*")
    .eq("order_id", order.id);

  const items = itemRows ?? [];
  if (items.length === 0) {
    return { status: "error", error: "Order has no items to deliver." };
  }

  const mismatch = amountMismatch(order.amount_cents, order.currency, options.paid);
  if (mismatch) {
    /*
     * Money may well have moved, so this is not a refusal of the payment — it is
     * a refusal to hand over files against a confirmation that does not describe
     * this order. Left pending and undelivered, so it stands out in /admin as
     * something to look at rather than being quietly delivered or quietly lost.
     */
    console.error(`Order ${order.order_number} not delivered: ${mismatch}`);
    return { status: "error", error: mismatch };
  }

  if (order.status !== "paid") {
    const { error } = await supabase
      .from("orders")
      .update({
        status: "paid",
        paid_at: order.paid_at ?? new Date().toISOString(),
        provider_payment_id: options.providerPaymentId ?? order.provider_payment_id,
        buyer_country: options.buyerCountry ?? order.buyer_country,
      })
      .eq("id", order.id);

    if (error) return { status: "error", error: error.message };
  }

  const lost = await claimExclusives(order.id, items);
  if (lost.length > 0) {
    /*
     * Two payments cleared for the same exclusive. The hold at checkout makes
     * this very unlikely, but if it happens the buyer must not be handed files
     * for a beat somebody else owns. The order is left paid and undelivered so
     * it shows up in /admin as needing a refund.
     */
    console.error(
      `Order ${order.order_number} paid for an exclusive already sold: ${lost.join(", ")}. Refund it.`
    );
    return {
      status: "error",
      error: `Exclusive rights to ${lost.join(", ")} had already sold. This order needs refunding.`,
    };
  }

  const token = await mintDownloadToken(order.id, { replaceUnused: true });
  const downloadUrl = absoluteUrl(`/download/${token}`);

  const { data: tokenRow } = await supabase
    .from("download_tokens")
    .select("expires_at")
    .eq("order_id", order.id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  let emailed = false;
  try {
    emailed = await sendDeliveryEmail({
      to: order.customer_email,
      customerName: order.customer_name,
      orderNumber: order.order_number,
      amountCents: order.amount_cents,
      currency: order.currency,
      downloadUrl,
      expiresAt: tokenRow?.expires_at ?? new Date().toISOString(),
      items: items.map((item) => ({
        beatTitle: item.beat_title,
        licenseName: item.license_name,
        licenseTerms: item.license_terms,
        fileCount: parseFileSnapshots(item.files).length,
      })),
    });
  } catch (cause) {
    // The money is taken and the link exists; surfacing the email failure lets
    // the webhook retry and keeps the order visible as undelivered in /admin.
    console.error("Delivery email failed", cause);
  }

  if (emailed) {
    await supabase
      .from("orders")
      .update({ delivered_at: new Date().toISOString() })
      .eq("id", order.id);
  }

  return { status: "fulfilled", downloadUrl, emailed };
}

/**
 * Describes how a confirmed payment fails to match its order, or null when it
 * matches or when the caller had nothing to compare.
 *
 * An unreadable amount counts as a mismatch rather than as no opinion: the point
 * of the check is that delivery requires a confirmed figure, and a caller that
 * meant to skip the check passes no `paid` at all.
 */
function amountMismatch(
  owedCents: number,
  owedCurrency: string,
  paid: FulfillOptions["paid"]
): string | null {
  if (!paid) return null;

  if (paid.amountCents === null || paid.currency === null) {
    return "the provider did not report an amount for this payment";
  }

  if (paid.amountCents !== owedCents) {
    return `the payment was ${paid.amountCents} but the order is ${owedCents}`;
  }

  if (paid.currency.toUpperCase() !== owedCurrency.toUpperCase()) {
    return `the payment was in ${paid.currency} but the order is in ${owedCurrency}`;
  }

  return null;
}

/**
 * An exclusive sale takes the beat off the store: the flag is stamped and every
 * tier for that beat is deactivated so no further licenses can be bought.
 *
 * Returns the titles this order did *not* win. The database decides, in one
 * locked statement per beat, so two orders arriving together cannot both be
 * told they own the beat. Re-running for the winning order stays a success,
 * which matters because webhooks retry.
 */
async function claimExclusives(
  orderId: string,
  items: Array<{ beat_id: string | null; license_type_id: string | null; beat_title: string }>
): Promise<string[]> {
  const supabase = createServiceClient();

  const licenseTypeIds = [
    ...new Set(items.map((item) => item.license_type_id).filter((id): id is string => Boolean(id))),
  ];
  if (licenseTypeIds.length === 0) return [];

  const { data: types } = await supabase
    .from("license_types")
    .select("id, is_exclusive")
    .in("id", licenseTypeIds);

  const exclusiveIds = new Set(
    (types ?? []).filter((type) => type.is_exclusive).map((type) => type.id)
  );
  if (exclusiveIds.size === 0) return [];

  const claims = new Map<string, string>();
  for (const item of items) {
    if (!item.beat_id || !item.license_type_id) continue;
    if (!exclusiveIds.has(item.license_type_id)) continue;
    claims.set(item.beat_id, item.beat_title);
  }

  const lost: string[] = [];
  for (const [beatId, title] of claims) {
    const { data: won, error } = await supabase.rpc("claim_exclusive_sale", {
      target_beat_id: beatId,
      holder_order_id: orderId,
    });
    if (error || !won) lost.push(title);
  }

  return lost;
}

/** Marks an order refunded; download tokens are revoked at the same time. */
export async function refundOrder(orderId: string) {
  const supabase = createServiceClient();
  const now = new Date().toISOString();

  await supabase
    .from("orders")
    .update({ status: "refunded", refunded_at: now })
    .eq("id", orderId);

  await revokeTokens(orderId, now);
}

/**
 * Marks an order disputed and cuts off its downloads.
 *
 * Kept separate from a refund because a dispute is not one: no money has gone
 * back yet, and the claim may well be decided in the store's favour. What the
 * two share is that access stops immediately — under the licence terms, a
 * payment being reversed or challenged suspends the licence, so continuing to
 * serve files would be handing over the goods while their payment is in doubt.
 *
 * Existing links are revoked rather than deleted, so the order still shows what
 * was downloaded and when, which is the evidence the dispute is answered with.
 */
export async function disputeOrder(orderId: string) {
  const supabase = createServiceClient();
  const now = new Date().toISOString();

  const { data: order } = await supabase
    .from("orders")
    .select("status, disputed_at, order_number")
    .eq("id", orderId)
    .maybeSingle();

  if (!order) return;

  // A refund already recorded is the further-along outcome; a dispute notice
  // arriving afterwards should not walk the order backwards.
  if (order.status === "refunded") return;
  if (order.disputed_at) return;

  await supabase
    .from("orders")
    .update({ status: "disputed", disputed_at: now })
    .eq("id", orderId);

  await revokeTokens(orderId, now);

  console.warn(
    `Order ${order.order_number} disputed. Downloads revoked; answer it in the provider dashboard.`
  );
}

async function revokeTokens(orderId: string, at: string) {
  const supabase = createServiceClient();
  await supabase
    .from("download_tokens")
    .update({ revoked_at: at })
    .eq("order_id", orderId)
    .is("revoked_at", null);
}
