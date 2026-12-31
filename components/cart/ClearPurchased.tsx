"use client";

import { useEffect } from "react";
import { useCart } from "@/components/cart/CartProvider";

/**
 * Empties the cart once an order is confirmed.
 *
 * Deliberately not done when handing off to the payment provider: an abandoned
 * or cancelled checkout has to come back to a cart that is still intact. Only
 * the beats actually bought are removed, so anything added from another tab in
 * the meantime survives.
 */
export function ClearPurchased({ beatSlugs }: { beatSlugs: string[] }) {
  const { remove, ready } = useCart();
  const key = beatSlugs.join(",");

  useEffect(() => {
    if (!ready) return;
    for (const slug of key ? key.split(",") : []) remove(slug);
  }, [key, ready, remove]);

  return null;
}
