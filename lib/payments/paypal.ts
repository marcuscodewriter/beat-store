import { optionalEnv, requireEnv } from "@/lib/config/env";
import type { PaymentAdapter } from "@/lib/payments/types";

/**
 * PayPal Orders v2 over plain REST.
 *
 * Stripe's built-in PayPal support is only offered to merchants in Europe, so a
 * US store needs its own integration to accept PayPal and Venmo.
 */
function apiBase() {
  return optionalEnv("PAYPAL_MODE") === "live"
    ? "https://api-m.paypal.com"
    : "https://api-m.sandbox.paypal.com";
}

async function getAccessToken(): Promise<string> {
  const credentials = Buffer.from(
    `${requireEnv("PAYPAL_CLIENT_ID")}:${requireEnv("PAYPAL_CLIENT_SECRET")}`
  ).toString("base64");

  const response = await fetch(`${apiBase()}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      authorization: `Basic ${credentials}`,
      "content-type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`PayPal auth failed (${response.status}): ${await response.text()}`);
  }

  const body = (await response.json()) as { access_token?: string };
  if (!body.access_token) throw new Error("PayPal did not return an access token.");
  return body.access_token;
}

type PayPalMoney = { currency_code?: string; value?: string };

type PayPalOrder = {
  id: string;
  status: string;
  links?: Array<{ rel: string; href: string }>;
  purchase_units?: Array<{
    custom_id?: string;
    amount?: PayPalMoney;
    payments?: {
      captures?: Array<{ id: string; status: string; amount?: PayPalMoney }>;
    };
  }>;
  payer?: { email_address?: string };
};

/**
 * PayPal quotes money as a decimal string in the currency's own units, so it has
 * to come back to minor units to be compared with an order total. Rounded rather
 * than truncated: "33.30" parses to 33.299999999999997 in binary floating point,
 * and truncating that would read as a penny short and refuse a good payment.
 */
export function payPalMinorUnits(money: PayPalMoney | undefined): number | null {
  const value = Number.parseFloat(money?.value ?? "");
  return Number.isFinite(value) ? Math.round(value * 100) : null;
}

export const paypalAdapter: PaymentAdapter = {
  id: "paypal",
  label: "PayPal & Venmo",
  isConfigured: () =>
    Boolean(optionalEnv("PAYPAL_CLIENT_ID") && optionalEnv("PAYPAL_CLIENT_SECRET")),

  async createCheckout({
    orderId,
    orderNumber,
    items,
    amountCents,
    currency,
    successUrl,
    cancelUrl,
  }) {
    const token = await getAccessToken();
    const currencyCode = currency.toUpperCase();

    const itemTotalCents = items.reduce((total, item) => total + item.amountCents, 0);
    if (itemTotalCents !== amountCents) {
      // PayPal rejects a breakdown that does not add up, so fail here with
      // something readable rather than on a 422 from the API.
      throw new Error("PayPal line items do not sum to the order total.");
    }

    const description =
      items.length === 1
        ? (items[0]?.name ?? "Beat license")
        : `${items.length} beat licenses`;

    const response = await fetch(`${apiBase()}/v2/checkout/orders`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        // Retrying the same order id must not create a second PayPal order.
        "PayPal-Request-Id": orderId,
      },
      body: JSON.stringify({
        intent: "CAPTURE",
        // Deliberately one purchase unit holding every line: a cart is a single
        // payment, and multiple units would mean multiple captures to reconcile.
        purchase_units: [
          {
            reference_id: orderId,
            custom_id: orderId,
            invoice_id: orderNumber,
            description: description.slice(0, 127),
            amount: {
              currency_code: currencyCode,
              value: (amountCents / 100).toFixed(2),
              breakdown: {
                item_total: {
                  currency_code: currencyCode,
                  value: (itemTotalCents / 100).toFixed(2),
                },
              },
            },
            items: items.map((item) => ({
              name: item.name.slice(0, 127),
              quantity: "1",
              unit_amount: {
                currency_code: currencyCode,
                value: (item.amountCents / 100).toFixed(2),
              },
            })),
          },
        ],
        payment_source: {
          paypal: {
            experience_context: {
              user_action: "PAY_NOW",
              shipping_preference: "NO_SHIPPING",
              return_url: successUrl,
              cancel_url: cancelUrl,
            },
          },
        },
      }),
      cache: "no-store",
    });

    if (!response.ok) {
      throw new Error(`PayPal order failed (${response.status}): ${await response.text()}`);
    }

    const order = (await response.json()) as PayPalOrder;
    const link =
      order.links?.find((entry) => entry.rel === "payer-action") ??
      order.links?.find((entry) => entry.rel === "approve");

    if (!link?.href) throw new Error("PayPal did not return an approval link.");
    return { url: link.href, providerRef: order.id };
  },
};

export async function getPayPalOrder(providerRef: string): Promise<PayPalOrder> {
  const token = await getAccessToken();
  const response = await fetch(`${apiBase()}/v2/checkout/orders/${providerRef}`, {
    headers: { authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(`Could not read PayPal order (${response.status}): ${await response.text()}`);
  }
  return (await response.json()) as PayPalOrder;
}

export type PayPalCaptureResult = {
  completed: boolean;
  captureId: string | null;
  payerEmail: string | null;
  /**
   * The order this payment was created for, and what actually cleared. Both are
   * checked before anything is delivered, so a completed capture belonging to
   * some other order cannot fulfil this one.
   */
  customId: string | null;
  amountCents: number | null;
  currency: string | null;
};

/**
 * Captures an approved order. Safe to call more than once: an already-captured
 * order reports ORDER_ALREADY_CAPTURED, which is treated as success so the
 * return-page capture and the webhook capture cannot conflict.
 */
export async function capturePayPalOrder(providerRef: string): Promise<PayPalCaptureResult> {
  const token = await getAccessToken();

  const response = await fetch(`${apiBase()}/v2/checkout/orders/${providerRef}/capture`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
      "PayPal-Request-Id": `capture-${providerRef}`,
    },
    cache: "no-store",
  });

  if (!response.ok) {
    const text = await response.text();
    if (text.includes("ORDER_ALREADY_CAPTURED")) {
      const existing = await getPayPalOrder(providerRef);
      return readCapture(existing);
    }
    throw new Error(`PayPal capture failed (${response.status}): ${text}`);
  }

  return readCapture((await response.json()) as PayPalOrder);
}

function readCapture(order: PayPalOrder): PayPalCaptureResult {
  const unit = order.purchase_units?.[0];
  const capture = unit?.payments?.captures?.[0];
  // The capture is what was actually taken; the unit amount is what was asked
  // for, and stands in only when a capture has not been reported back yet.
  const money = capture?.amount ?? unit?.amount;

  return {
    completed: order.status === "COMPLETED" || capture?.status === "COMPLETED",
    captureId: capture?.id ?? null,
    payerEmail: order.payer?.email_address ?? null,
    customId: unit?.custom_id ?? null,
    amountCents: payPalMinorUnits(money),
    currency: money?.currency_code ?? null,
  };
}

/** Verifies a webhook signature with PayPal's verification endpoint. */
export async function verifyPayPalWebhook(
  headers: Headers,
  rawBody: string
): Promise<boolean> {
  const webhookId = optionalEnv("PAYPAL_WEBHOOK_ID");
  if (!webhookId) return false;

  const token = await getAccessToken();
  const response = await fetch(`${apiBase()}/v1/notifications/verify-webhook-signature`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({
      auth_algo: headers.get("paypal-auth-algo"),
      cert_url: headers.get("paypal-cert-url"),
      transmission_id: headers.get("paypal-transmission-id"),
      transmission_sig: headers.get("paypal-transmission-sig"),
      transmission_time: headers.get("paypal-transmission-time"),
      webhook_id: webhookId,
      webhook_event: JSON.parse(rawBody),
    }),
    cache: "no-store",
  });

  if (!response.ok) return false;
  const body = (await response.json()) as { verification_status?: string };
  return body.verification_status === "SUCCESS";
}
