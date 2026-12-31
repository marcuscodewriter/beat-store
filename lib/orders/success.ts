import { createServiceClient } from "@/lib/supabase/service";
import { getStripe } from "@/lib/payments/stripe";
import { capturePayPalOrder } from "@/lib/payments/paypal";
import { fulfillOrder } from "@/lib/orders/fulfill";
import { deliverableNames } from "@/lib/orders/filenames";
import { mintDownloadToken } from "@/lib/orders/tokens";
import { optionalEnv } from "@/lib/config/env";
import { parseFileSnapshots } from "@/lib/beats/mappers";
import type { OrderFileSnapshot, PaymentProvider } from "@/lib/types";

export type SuccessState = {
  status: "paid" | "processing" | "not-found";
  orderNumber?: string;
  email?: string;
  customerName?: string | null;
  amountCents?: number;
  currency?: string;
  items?: Array<{
    beatTitle: string;
    beatSlug: string;
    licenseName: string;
    /** `downloadName` is what the buyer's browser will save each file as. */
    files: Array<OrderFileSnapshot & { downloadName: string }>;
  }>;
  /** Only set when the payment was confirmed with the provider on this request. */
  downloadToken?: string;
  emailSent?: boolean;
};

type Args = {
  orderId: string;
  provider?: PaymentProvider;
  sessionId?: string;
  paypalToken?: string;
};

/**
 * Resolves what to show after a redirect back from the payment provider.
 *
 * Instant download links are only handed out when the payment is confirmed
 * against Stripe or PayPal on this request. Knowing an order id is never enough
 * on its own, and webhooks remain the authority for marking an order paid.
 */
export async function resolveSuccess({
  orderId,
  provider,
  sessionId,
  paypalToken,
}: Args): Promise<SuccessState> {
  const supabase = createServiceClient();

  const { data: order } = await supabase
    .from("orders")
    .select("*")
    .eq("id", orderId)
    .maybeSingle();

  if (!order) return { status: "not-found" };

  /*
   * What the provider confirmed on this request, or null if it confirmed
   * nothing. Carried through to fulfilment rather than reduced to a boolean, so
   * the amount that cleared is checked against the order in the one place that
   * decides whether files go out.
   */
  let confirmed: { amountCents: number | null; currency: string | null } | null = null;

  if (provider === "stripe" && sessionId && optionalEnv("STRIPE_SECRET_KEY")) {
    confirmed = await verifyStripeSession(sessionId, order.id);
  }

  if (provider === "paypal" && paypalToken) {
    confirmed = await verifyPayPalReturn(paypalToken, order.id, order.provider_ref);
  }

  // The webhook is usually first, but capturing here means a slow or
  // misconfigured webhook does not leave a paying customer empty-handed.
  let emailSent: boolean | undefined;
  let verified = confirmed !== null;

  if (confirmed && order.status !== "paid") {
    const result = await fulfillOrder(order.id, { paid: confirmed });
    emailSent = result.emailed;
    // A confirmation that does not match the order buys nothing: no instant
    // link, and the page reports the order as still processing.
    if (result.status === "error") verified = false;
  }

  const { data: fresh } = await supabase
    .from("orders")
    .select("*")
    .eq("id", order.id)
    .maybeSingle();

  const currentOrder = fresh ?? order;

  if (currentOrder.status !== "paid") {
    return {
      status: "processing",
      orderNumber: currentOrder.order_number,
      email: currentOrder.customer_email,
      amountCents: currentOrder.amount_cents,
      currency: currentOrder.currency,
    };
  }

  const { data: items } = await supabase
    .from("order_items")
    .select("beat_id, beat_title, beat_slug, license_name, files")
    .eq("order_id", currentOrder.id);

  // Tempo and key only spell the filename, so they are read from the beat rather
  // than the order snapshot. Matches what the download page and emails show.
  const beatIds = [...new Set((items ?? []).map((item) => item.beat_id).filter(Boolean))];
  const { data: beatRows } = beatIds.length
    ? await supabase.from("beats").select("id, bpm, musical_key").in("id", beatIds as string[])
    : { data: [] };

  const beatsById = new Map((beatRows ?? []).map((beat) => [beat.id, beat]));

  return {
    status: "paid",
    orderNumber: currentOrder.order_number,
    email: currentOrder.customer_email,
    customerName: currentOrder.customer_name,
    amountCents: currentOrder.amount_cents,
    currency: currentOrder.currency,
    emailSent: emailSent ?? Boolean(currentOrder.delivered_at),
    items: (items ?? []).map((item) => {
      const files = parseFileSnapshots(item.files);
      const beat = item.beat_id ? beatsById.get(item.beat_id) : null;
      const names = deliverableNames(
        { title: item.beat_title, bpm: beat?.bpm, musicalKey: beat?.musical_key },
        files
      );

      return {
        beatTitle: item.beat_title,
        beatSlug: item.beat_slug,
        licenseName: item.license_name,
        files: files.map((file, index) => ({
          ...file,
          downloadName: names[index] ?? file.filename,
        })),
      };
    }),
    /*
     * A short-lived link for the browser sitting on this page. The emailed link
     * is the durable one, so this gets a small budget of its own rather than a
     * second full allowance that would quietly double what the order is worth
     * if it were passed around.
     */
    downloadToken: verified
      ? await mintDownloadToken(currentOrder.id, { ttlHours: 24, maxUses: 10 })
      : undefined,
  };
}

/** What cleared, or null if this session is not a paid session for this order. */
type Confirmation = { amountCents: number | null; currency: string | null } | null;

async function verifyStripeSession(sessionId: string, orderId: string): Promise<Confirmation> {
  try {
    const session = await getStripe().checkout.sessions.retrieve(sessionId);
    const matches =
      session.metadata?.orderId === orderId || session.client_reference_id === orderId;
    if (!matches || session.payment_status !== "paid") return null;
    return { amountCents: session.amount_total, currency: session.currency };
  } catch (cause) {
    console.error("Could not verify Stripe session", cause);
    return null;
  }
}

async function verifyPayPalReturn(
  paypalToken: string,
  orderId: string,
  providerRef: string | null
): Promise<Confirmation> {
  if (providerRef && providerRef !== paypalToken) return null;
  try {
    const capture = await capturePayPalOrder(paypalToken);
    if (!capture.completed) return null;

    /*
     * The token arrives in the query string, so on an order whose provider_ref
     * was never stored the check above cannot run. This is the one that always
     * can: PayPal echoes back the order the payment was created for, and a
     * capture naming a different order is not evidence for this one.
     */
    if (capture.customId && capture.customId !== orderId) {
      console.error(`PayPal token ${paypalToken} belongs to order ${capture.customId}`);
      return null;
    }

    // Attach the capture id so refund webhooks can find this order later.
    if (capture.captureId) {
      const supabase = createServiceClient();
      await supabase
        .from("orders")
        .update({ provider_payment_id: capture.captureId })
        .eq("id", orderId);
    }

    return { amountCents: capture.amountCents, currency: capture.currency };
  } catch (cause) {
    console.error("Could not capture PayPal order", cause);
    return null;
  }
}
