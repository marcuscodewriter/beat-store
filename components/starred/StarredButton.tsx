"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useStarred } from "@/components/starred/StarredProvider";
import { StarFilledIcon, StarIcon } from "@/components/icons";
import { cn } from "@/lib/utils";

/**
 * The way into the starred view.
 *
 * No count badge: unlike the cart, where the number is the thing you are about
 * to pay for, how many beats are starred does not change what anybody does next.
 * The star fills in once there is something there, which is enough.
 */
export function StarredButton() {
  const { count, ready } = useStarred();
  const pathname = usePathname();
  const active = pathname === "/starred";

  const Glyph = ready && count > 0 ? StarFilledIcon : StarIcon;

  return (
    <Link
      href="/starred"
      aria-label={
        count > 0 ? `Starred, ${count} ${count === 1 ? "beat" : "beats"}` : "Starred, empty"
      }
      className={cn(
        "group/starred flex size-8 items-center justify-center border transition-all duration-300",
        active
          ? "border-accent/60 bg-accent/10 text-accent"
          : "border-line text-fg-muted hover:border-accent/60 hover:bg-accent/[0.06] hover:text-accent-soft hover:shadow-glow"
      )}
    >
      <Glyph className="size-4 transition-transform duration-300 group-hover/starred:scale-110" />
    </Link>
  );
}
