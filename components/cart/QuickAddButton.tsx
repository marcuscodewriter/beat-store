"use client";

import { useCart } from "@/components/cart/CartProvider";
import { CartIcon, CheckIcon } from "@/components/icons";
import { cn } from "@/lib/utils";

type Props = {
  beatSlug: string;
  beatTitle: string;
  /** Cheapest tier: the sensible default when adding straight from the grid. */
  licenseId: string;
  className?: string;
};

/**
 * One-tap add from the catalogue grid. Always visible on touch screens, where
 * there is no hover to reveal it.
 */
export function QuickAddButton({ beatSlug, beatTitle, licenseId, className }: Props) {
  const { licenseFor, add, remove } = useCart();
  const inCart = licenseFor(beatSlug) !== null;

  return (
    <button
      type="button"
      title={inCart ? "In your cart" : "Add to cart"}
      aria-label={inCart ? `Remove ${beatTitle} from your cart` : `Add ${beatTitle} to your cart`}
      onClick={() => (inCart ? remove(beatSlug) : add(beatSlug, licenseId))}
      className={cn(
        "flex size-8 items-center justify-center border backdrop-blur-sm transition-all duration-200 active:scale-95",
        inCart
          ? "border-accent bg-accent/20 text-accent shadow-glow"
          : "border-line-strong bg-ink/80 text-fg-muted hover:border-accent hover:bg-accent/15 hover:text-accent",
        className
      )}
    >
      {inCart ? <CheckIcon className="size-4" /> : <CartIcon className="size-4" />}
    </button>
  );
}
