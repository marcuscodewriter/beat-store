import { NextResponse } from "next/server";
import { z } from "zod";
import { cartItemsSchema } from "@/lib/cart/schema";
import { resolveCart } from "@/lib/cart/resolve";

const bodySchema = z.object({ items: cartItemsSchema });

/**
 * Prices the cart. The browser only stores beat slugs and license ids, so the
 * cart page asks here for titles, artwork and current prices on every load —
 * which also surfaces anything that sold or changed price since it was added.
 */
export async function POST(request: Request) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Could not read the cart." }, { status: 400 });
  }

  try {
    return NextResponse.json(await resolveCart(parsed.data.items));
  } catch (cause) {
    console.error("Cart resolve failed", cause);
    return NextResponse.json({ error: "Could not load the cart right now." }, { status: 500 });
  }
}
