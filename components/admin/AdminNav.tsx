"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const links = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/analytics", label: "Analytics" },
  { href: "/admin/beats", label: "Beats" },
  { href: "/admin/orders", label: "Orders" },
  { href: "/admin/licenses", label: "Licenses" },
  { href: "/admin/settings", label: "Settings" },
] as const;

/**
 * Wraps onto as many rows as it needs instead of scrolling sideways. A
 * horizontal scroller here swallowed vertical touch gestures, so dragging the
 * page from the nav row fought the page scroll on a phone.
 */
export function AdminNav() {
  const pathname = usePathname();

  return (
    // Six across only from the width where the longest label actually fits
    // (measured at ~66px a tab, so ~416px of nav); every narrower phone gets a
    // tidy 3 + 3 rather than six ellipsised tabs.
    <nav className="grid w-full grid-cols-3 gap-1 min-[480px]:grid-cols-6 sm:flex sm:w-auto sm:items-center">
      {links.map((link) => {
        const active =
          link.href === "/admin" ? pathname === "/admin" : pathname.startsWith(link.href);
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              // A segmented bar on a phone: equal targets, no scrolling. From
              // sm up it is the plain inline row again.
              "relative truncate border px-1 py-2 text-center font-mono text-[0.625rem] tracking-normal uppercase transition-all duration-200 sm:border-0 sm:px-3 sm:py-1.5 sm:text-[0.6875rem] sm:tracking-[0.16em]",
              active
                ? "border-accent/40 bg-accent/10 text-accent sm:bg-transparent sm:after:absolute sm:after:inset-x-2 sm:after:-bottom-px sm:after:h-px sm:after:bg-accent"
                : "border-line text-fg-muted hover:border-accent/40 hover:text-accent-soft sm:border-0"
            )}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
