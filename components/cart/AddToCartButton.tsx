"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useCart } from "@/components/cart/CartProvider";
import { CartIcon, CheckIcon, PlusIcon } from "@/components/icons";
import { cn } from "@/lib/utils";

type Props = {
  beatSlug: string;
  licenseId: string;
  /** Tier name, used to tell the buttons apart to a screen reader. */
  licenseName: string;
  className?: string;
};

/**
 * Adding a beat that is already in the cart under another tier switches the tier
 * rather than adding a second line, so the label says so up front instead of
 * letting somebody think they are buying the same beat twice.
 */
export function AddToCartButton({ beatSlug, licenseId, licenseName, className }: Props) {
  const router = useRouter();
  const { ready, licenseFor, add } = useCart();
  const [flash, setFlash] = useState<"switched" | "full" | null>(null);

  const inCart = licenseFor(beatSlug);
  const isThisTier = inCart === licenseId;
  const isOtherTier = Boolean(inCart) && !isThisTier;

  useEffect(() => {
    if (!flash) return;
    const timer = window.setTimeout(() => setFlash(null), 2200);
    return () => window.clearTimeout(timer);
  }, [flash]);

  function onClick() {
    if (isThisTier) {
      router.push("/cart");
      return;
    }
    const result = add(beatSlug, licenseId);
    if (result === "switched" || result === "full") setFlash(result);
  }

  const label = (() => {
    if (flash === "full") return "Cart is full";
    if (isThisTier) return "In cart";
    if (flash === "switched") return "Tier switched";
    if (isOtherTier) return "Switch to this tier";
    return "Add to cart";
  })();

  return (
    <button
      type="button"
      onClick={onClick}
      // The visible label reads the same on every tier, and which tier it
      // belongs to is only clear from the surrounding card. Naming it here is
      // what tells the buttons apart to a screen reader.
      aria-label={`${label}: ${licenseName}`}
      // Rendered before hydration too, so the layout never shifts; it just
      // cannot know the cart contents yet.
      aria-busy={!ready}
      className={cn(
        "group/add inline-flex h-9 items-center justify-center gap-1.5 border px-3 font-mono text-[0.6875rem] tracking-[0.14em] uppercase transition-all duration-200 active:translate-y-px",
        flash === "full"
          ? "border-warn/50 bg-warn/10 text-warn"
          : isThisTier
            ? "border-accent/50 bg-accent/10 text-accent"
            : "border-line-strong text-fg-muted hover:border-accent/60 hover:bg-accent/[0.06] hover:text-accent-soft",
        className
      )}
    >
      {isThisTier ? (
        <CheckIcon className="size-3.5" />
      ) : isOtherTier ? (
        <CartIcon className="size-3.5" />
      ) : (
        <PlusIcon className="size-3.5 transition-transform duration-200 group-hover/add:rotate-90" />
      )}
      {label}
    </button>
  );
}
