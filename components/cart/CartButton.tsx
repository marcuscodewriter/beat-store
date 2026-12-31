"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCart } from "@/components/cart/CartProvider";
import { CartIcon } from "@/components/icons";
import { cn } from "@/lib/utils";

export function CartButton() {
  const { count, ready } = useCart();
  const pathname = usePathname();
  const active = pathname === "/cart";

  return (
    <Link
      href="/cart"
      aria-label={
        count > 0 ? `Cart, ${count} ${count === 1 ? "beat" : "beats"}` : "Cart, empty"
      }
      className={cn(
        "group/cart relative flex size-8 items-center justify-center border transition-all duration-300",
        active
          ? "border-accent/60 bg-accent/10 text-accent"
          : "border-line text-fg-muted hover:border-accent/60 hover:bg-accent/[0.06] hover:text-accent-soft hover:shadow-glow"
      )}
    >
      <CartIcon className="size-4 transition-transform duration-300 group-hover/cart:scale-110" />
      {/* Hidden until the stored cart is read, so the count never flashes zero. */}
      {ready && count > 0 ? (
        <span className="animate-rise absolute -top-1.5 -right-1.5 flex min-w-4 items-center justify-center border border-accent bg-ink px-1 font-mono text-[9px] leading-4 font-bold text-accent shadow-glow">
          {count}
        </span>
      ) : null}
    </Link>
  );
}
