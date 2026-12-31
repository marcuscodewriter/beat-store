import { z } from "zod";
import { CART_MAX_ITEMS } from "@/lib/cart/limits";

export const cartItemSchema = z.object({
  beatSlug: z.string().trim().min(1).max(120),
  licenseId: z.string().uuid(),
});

export const cartItemsSchema = z.array(cartItemSchema).max(CART_MAX_ITEMS);
