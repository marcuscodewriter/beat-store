import Link from "next/link";
import { SocialButtons } from "@/components/social/SocialButtons";
import { siteConfig } from "@/lib/config/site";

const links = [
  { href: "/", label: "Beats" },
  { href: "/licenses", label: "Licenses" },
  { href: "/orders/lookup", label: "My downloads" },
  { href: "/terms", label: "Terms" },
  { href: "/privacy", label: "Privacy" },
] as const;

export function SiteFooter() {
  return (
    <footer className="relative mt-24 border-t border-line bg-ink-2/70">
      <span
        aria-hidden
        className="pointer-events-none absolute inset-x-0 -top-px h-px bg-gradient-to-r from-transparent via-accent/30 to-transparent"
      />

      <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="flex flex-col gap-10 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-4">
            <p className="font-mono text-sm tracking-[0.32em] text-fg uppercase">
              {siteConfig.name}
            </p>
            <SocialButtons />
          </div>

          <nav className="grid grid-cols-2 gap-x-12 gap-y-2.5">
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="group/f flex items-center gap-2 font-mono text-[0.6875rem] tracking-[0.16em] text-fg-muted uppercase transition-colors duration-200 hover:text-accent-soft"
              >
                <span
                  aria-hidden
                  className="text-accent/0 transition-colors duration-200 group-hover/f:text-accent"
                >
                  &gt;
                </span>
                {link.label}
              </Link>
            ))}
          </nav>
        </div>

        <p className="mt-12 font-mono text-[0.6875rem] tracking-[0.12em] text-fg-dim">
          &copy; {new Date().getFullYear()} {siteConfig.name} LLC — all rights reserved
        </p>
      </div>
    </footer>
  );
}
