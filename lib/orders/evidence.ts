import { requireAdmin } from "@/lib/auth/admin";
import { createServiceClient } from "@/lib/supabase/service";
import { formatPrice } from "@/lib/utils";

export type OrderEvidence = {
  orderNumber: string;
  status: string;
  provider: string;
  providerRef: string | null;
  providerPaymentId: string | null;
  amountCents: number;
  currency: string;
  customerEmail: string;
  customerName: string | null;
  buyerCountry: string | null;
  createdAt: string;
  paidAt: string | null;
  deliveredAt: string | null;
  disputedAt: string | null;
  acceptance: {
    version: string | null;
    at: string | null;
    ip: string | null;
    userAgent: string | null;
  };
  items: Array<{ beatTitle: string; licenseName: string; fileCount: number }>;
  downloads: Array<{
    at: string;
    ip: string | null;
    userAgent: string | null;
    filePath: string | null;
  }>;
  downloadCount: number;
};

/**
 * Everything known about one order that is worth showing a payment processor.
 *
 * A digital-goods dispute is not won by arguing; it is won by attaching a record
 * that the buyer agreed to specific terms at a specific time from a specific
 * address, that the files were emailed, and that somebody then downloaded them.
 * All of it is already stored across four tables, which is no use at the moment
 * it is needed — a dispute has a deadline measured in days. So it is gathered in
 * one place, in the order a processor's evidence form asks for it.
 *
 * Runs with the service role because the download log is readable by nobody
 * through RLS, and re-checks admin membership itself rather than trusting the
 * page it happens to be rendered on.
 */
export async function getOrderEvidence(orderId: string): Promise<OrderEvidence | null> {
  await requireAdmin();

  const supabase = createServiceClient();

  const { data: order } = await supabase
    .from("orders")
    .select("*")
    .eq("id", orderId)
    .maybeSingle();

  if (!order) return null;

  const { data: items } = await supabase
    .from("order_items")
    .select("beat_title, license_name, files")
    .eq("order_id", orderId);

  const { data: tokens } = await supabase
    .from("download_tokens")
    .select("id")
    .eq("order_id", orderId);

  const tokenIds = (tokens ?? []).map((token) => token.id);

  // Newest first, and capped: a dispute wants to see that downloads happened and
  // from where, not every line of a long history.
  const { data: events, count } = tokenIds.length
    ? await supabase
        .from("download_events")
        .select("created_at, ip, user_agent, file_path", { count: "exact" })
        .in("token_id", tokenIds)
        .order("created_at", { ascending: false })
        .limit(50)
    : { data: [], count: 0 };

  return {
    orderNumber: order.order_number,
    status: order.status,
    provider: order.provider,
    providerRef: order.provider_ref,
    providerPaymentId: order.provider_payment_id,
    amountCents: order.amount_cents,
    currency: order.currency,
    customerEmail: order.customer_email,
    customerName: order.customer_name,
    buyerCountry: order.buyer_country,
    createdAt: order.created_at,
    paidAt: order.paid_at,
    deliveredAt: order.delivered_at,
    disputedAt: order.disputed_at,
    acceptance: {
      version: order.terms_version,
      at: order.terms_accepted_at,
      ip: order.terms_accepted_ip,
      userAgent: order.terms_accepted_user_agent,
    },
    items: (items ?? []).map((item) => ({
      beatTitle: item.beat_title,
      licenseName: item.license_name,
      fileCount: Array.isArray(item.files) ? item.files.length : 0,
    })),
    downloads: (events ?? []).map((event) => ({
      at: event.created_at,
      ip: event.ip,
      userAgent: event.user_agent,
      filePath: event.file_path,
    })),
    downloadCount: count ?? 0,
  };
}

/**
 * The same record as plain text, ready to paste into Stripe's or PayPal's
 * evidence box.
 *
 * Deliberately unformatted: those forms take a plain textarea, and anything
 * clever survives the paste as noise. Written in the order a reviewer reads —
 * what was sold, what was agreed, that it was delivered, that it was taken.
 */
export function evidenceText(evidence: OrderEvidence): string {
  const lines: string[] = [];
  const unknown = "not recorded";

  lines.push(`ORDER ${evidence.orderNumber}`);
  lines.push(`Placed: ${evidence.createdAt}`);
  lines.push(
    `Amount: ${formatPrice(evidence.amountCents, evidence.currency)} via ${evidence.provider}`
  );
  if (evidence.providerPaymentId) lines.push(`Payment id: ${evidence.providerPaymentId}`);
  if (evidence.providerRef) lines.push(`Checkout reference: ${evidence.providerRef}`);
  lines.push(`Buyer: ${evidence.customerEmail}${evidence.customerName ? ` (${evidence.customerName})` : ""}`);
  if (evidence.buyerCountry) lines.push(`Billing country: ${evidence.buyerCountry}`);

  lines.push("");
  lines.push("PRODUCT: digital audio license, delivered by email. No physical shipment.");
  for (const item of evidence.items) {
    lines.push(`- ${item.beatTitle} — ${item.licenseName} license, ${item.fileCount} file(s)`);
  }

  lines.push("");
  lines.push("TERMS ACCEPTED AT CHECKOUT");
  lines.push(`Version: ${evidence.acceptance.version ?? unknown}`);
  lines.push(`Accepted at: ${evidence.acceptance.at ?? unknown}`);
  lines.push(`From IP: ${evidence.acceptance.ip ?? unknown}`);
  lines.push(`Browser: ${evidence.acceptance.userAgent ?? unknown}`);
  lines.push(
    "The buyer ticked a required box agreeing to the license terms and terms of service, and expressly asked for immediate delivery, acknowledging the loss of any right to cancel once the files were sent."
  );

  lines.push("");
  lines.push("DELIVERY");
  lines.push(`Payment confirmed: ${evidence.paidAt ?? unknown}`);
  lines.push(
    `Files emailed to ${evidence.customerEmail}: ${evidence.deliveredAt ?? "no delivery recorded"}`
  );

  lines.push("");
  lines.push(`DOWNLOADS: ${evidence.downloadCount} recorded`);
  if (evidence.downloads.length === 0) {
    lines.push("No downloads recorded against this order.");
  } else {
    for (const download of evidence.downloads) {
      lines.push(
        `${download.at} — ${download.ip ?? "no ip"} — ${download.filePath ?? "file not recorded"}`
      );
    }
  }

  if (evidence.disputedAt) {
    lines.push("");
    lines.push(`DISPUTE OPENED: ${evidence.disputedAt}. Download access was revoked at that time.`);
  }

  return lines.join("\n");
}
