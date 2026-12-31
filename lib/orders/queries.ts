import { createServerSupabase } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { groupBy, parseFileSnapshots } from "@/lib/beats/mappers";
import { getOverviewTotals } from "@/lib/reports/queries";
import type { Tables } from "@/lib/supabase/database.types";
import type { Order } from "@/lib/types";

function mapOrder(row: Tables<"orders">, items: Tables<"order_items">[]): Order {
  return {
    id: row.id,
    orderNumber: row.order_number,
    customerEmail: row.customer_email,
    customerName: row.customer_name,
    amountCents: row.amount_cents,
    currency: row.currency,
    status: row.status,
    provider: row.provider,
    providerRef: row.provider_ref,
    paidAt: row.paid_at,
    deliveredAt: row.delivered_at,
    refundedAt: row.refunded_at,
    createdAt: row.created_at,
    items: items.map((item) => ({
      id: item.id,
      beatId: item.beat_id,
      beatSlug: item.beat_slug,
      beatTitle: item.beat_title,
      licenseName: item.license_name,
      licenseTerms: item.license_terms,
      unitPriceCents: item.unit_price_cents,
      quantity: item.quantity,
      files: parseFileSnapshots(item.files),
    })),
  };
}

export async function listOrders(limit = 100): Promise<Order[]> {
  const supabase = await createServerSupabase();

  const { data: orders, error } = await supabase
    .from("orders")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) throw new Error(`Failed to load orders: ${error.message}`);
  if (!orders?.length) return [];

  const { data: items } = await supabase
    .from("order_items")
    .select("*")
    .in(
      "order_id",
      orders.map((order) => order.id)
    );

  const itemsByOrder = groupBy(items ?? [], (item) => item.order_id);
  return orders.map((order) => mapOrder(order, itemsByOrder.get(order.id) ?? []));
}

export async function getAdminOrder(id: string): Promise<Order | null> {
  const supabase = await createServerSupabase();
  const { data: order } = await supabase.from("orders").select("*").eq("id", id).maybeSingle();
  if (!order) return null;
  const { data: items } = await supabase.from("order_items").select("*").eq("order_id", order.id);
  return mapOrder(order, items ?? []);
}

/**
 * Used by the success page and the email-recovery flow, so it runs with the
 * service role rather than an admin session.
 */
export async function getOrderByIdInternal(id: string): Promise<Order | null> {
  const supabase = createServiceClient();
  const { data: order } = await supabase.from("orders").select("*").eq("id", id).maybeSingle();
  if (!order) return null;
  const { data: items } = await supabase.from("order_items").select("*").eq("order_id", order.id);
  return mapOrder(order, items ?? []);
}

export async function getPaidOrdersForEmail(email: string): Promise<Order[]> {
  const supabase = createServiceClient();
  const { data: orders } = await supabase
    .from("orders")
    .select("*")
    .eq("customer_email", email.trim().toLowerCase())
    .eq("status", "paid")
    .order("created_at", { ascending: false })
    .limit(50);

  if (!orders?.length) return [];

  const { data: items } = await supabase
    .from("order_items")
    .select("*")
    .in(
      "order_id",
      orders.map((order) => order.id)
    );

  const itemsByOrder = groupBy(items ?? [], (item) => item.order_id);
  return orders.map((order) => mapOrder(order, itemsByOrder.get(order.id) ?? []));
}

export type DashboardStats = {
  revenueCents: number;
  revenue30dCents: number;
  paidOrders: number;
  pendingOrders: number;
  publishedBeats: number;
  draftBeats: number;
  totalPlays: number;
  topBeats: Array<{ title: string; slug: string; playCount: number }>;
  /** Set when the reporting SQL could not be reached, so the page can say so. */
  unavailable: string | null;
};

/**
 * Counted by Postgres rather than here. The previous version selected every paid
 * order and every beat and reduced them in JavaScript, which quietly stopped
 * being true past a thousand of either: PostgREST caps a response at 1000 rows,
 * so revenue and play totals would have drifted down as the store grew, with
 * nothing to show that they had.
 */
export async function getDashboardStats(): Promise<DashboardStats> {
  const supabase = await createServerSupabase();

  const [totals, top] = await Promise.all([
    getOverviewTotals(),
    supabase
      .from("beats")
      .select("title, slug, play_count")
      .order("play_count", { ascending: false })
      .limit(5),
  ]);

  const topBeats = (top.data ?? []).map((row) => ({
    title: row.title,
    slug: row.slug,
    playCount: row.play_count,
  }));

  if (!totals) {
    return {
      revenueCents: 0,
      revenue30dCents: 0,
      paidOrders: 0,
      pendingOrders: 0,
      publishedBeats: 0,
      draftBeats: 0,
      totalPlays: 0,
      topBeats,
      unavailable: "Run supabase/migrations/0014_reporting.sql to see these numbers.",
    };
  }

  return {
    revenueCents: totals.allTime.paidCents,
    revenue30dCents: totals.last30.paidCents,
    paidOrders: totals.allTime.paidOrders,
    pendingOrders: totals.allTime.pendingOrders,
    publishedBeats: totals.allTime.beatsPublished,
    draftBeats: totals.allTime.beatsDraft,
    totalPlays: totals.allTime.plays,
    topBeats,
    unavailable: null,
  };
}
