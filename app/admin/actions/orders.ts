"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/admin";
import { fulfillOrder, refundOrder } from "@/lib/orders/fulfill";
import { createServiceClient } from "@/lib/supabase/service";

const idSchema = z.string().uuid();

export type OrderActionResult = { ok: boolean; message?: string; error?: string };

/** Sends a fresh download link for an order that is already paid. */
export async function resendDelivery(orderId: string): Promise<OrderActionResult> {
  await requireAdmin();
  if (!idSchema.safeParse(orderId).success) return { ok: false, error: "Invalid order" };

  const supabase = createServiceClient();
  const { data: order } = await supabase
    .from("orders")
    .select("status")
    .eq("id", orderId)
    .maybeSingle();

  if (!order) return { ok: false, error: "Order not found." };
  if (order.status !== "paid") {
    return { ok: false, error: "Only paid orders can be resent. Fulfill it first." };
  }

  const result = await fulfillOrder(orderId, { resend: true });
  revalidatePath(`/admin/orders/${orderId}`);
  revalidatePath("/admin/orders");

  if (result.status === "error") return { ok: false, error: result.error };
  return {
    ok: true,
    message: result.emailed
      ? "A new download link is on its way."
      : "Link created, but the email could not be sent. Check the Resend configuration.",
  };
}

/**
 * Marks a pending order paid by hand and delivers it. For the rare case where a
 * payment landed but the webhook never did.
 */
export async function manuallyFulfill(orderId: string): Promise<OrderActionResult> {
  await requireAdmin();
  if (!idSchema.safeParse(orderId).success) return { ok: false, error: "Invalid order" };

  const supabase = createServiceClient();
  const { data: order } = await supabase
    .from("orders")
    .select("status")
    .eq("id", orderId)
    .maybeSingle();

  if (!order) return { ok: false, error: "Order not found." };

  /*
   * Refunded and disputed orders are deliberately not fulfillable. Their links
   * were revoked because the money went back, and one click here would return
   * them to paid and mint a fresh token — handing the files to the one person
   * who has already demonstrated they will take them without paying.
   *
   * If a dispute is won, put the order back to pending first; that is a
   * deliberate act rather than a mis-click.
   */
  if (order.status === "refunded" || order.status === "disputed") {
    return {
      ok: false,
      error: `This order is ${order.status}, so it will not be delivered. Set it back to pending first if that is wrong.`,
    };
  }

  const result = await fulfillOrder(orderId, { resend: true });
  revalidatePath(`/admin/orders/${orderId}`);
  revalidatePath("/admin/orders");
  revalidatePath("/");

  if (result.status === "not-found") return { ok: false, error: "Order not found." };
  if (result.status === "error") return { ok: false, error: result.error };
  return {
    ok: true,
    message: result.emailed ? "Order fulfilled and emailed." : "Order fulfilled; email not sent.",
  };
}

/** Marks an order refunded and revokes its download links. */
export async function markRefunded(orderId: string): Promise<OrderActionResult> {
  await requireAdmin();
  if (!idSchema.safeParse(orderId).success) return { ok: false, error: "Invalid order" };

  await refundOrder(orderId);
  revalidatePath(`/admin/orders/${orderId}`);
  revalidatePath("/admin/orders");

  return {
    ok: true,
    message: "Marked as refunded and download links revoked. Refund the money in the provider dashboard.",
  };
}
