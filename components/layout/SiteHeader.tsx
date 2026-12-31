import Link from "next/link";
import { CartButton } from "@/components/cart/CartButton";
import { StarredButton } from "@/components/starred/StarredButton";
import { SocialButtons } from "@/components/social/SocialButtons";
import { siteConfig } from "@/lib/config/site";

const links = [
  { href: "/", label: "Beats" },
  { href: "/licenses", label: "Licenses" },
  { href: "/orders/lookup", label: "Downloads" },
] as const;

/**
 * The iOS app, which is a separate product rather than another page here.
 *
 * Kept out of `links` because it does not sit with them on both layouts. The
 * phone nav is already a three-way split of the full width, and a fourth item
 * squeezed all of them; up on the wordmark's row there is space the icon
 * buttons leave over. It is also styled as a chip rather than as nav text, so
 * that beside the wordmark it reads as its own thing and not as a tagline.
 */
const APP_STORE_URL = "https://apps.apple.com/us/app/audiozone/id1578123313";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-line/80 bg-ink/80 backdrop-blur-xl">
      {/*
        Two stacked rows until md, one row from there.

        Measured, the single row needs about 750px before the wordmark, the nav,
        the app chip and the icon buttons all fit; at 640 there is not room and
        the wordmark is the item that gets crushed to nothing. Only the gutter
        turns at sm, so the logo stays level with the page content beside it.

        The extra top padding on phones is what keeps the cart count badge, which
        sits above the button's top edge, from colliding with the top of the
        screen. The taller md header already leaves that room.
      */}
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 pt-4 pb-2.5 sm:px-6 md:h-16 md:flex-nowrap md:gap-4 md:pt-0 md:pb-0">
        {/*
          Stacked, these three share the top row and have to shrink rather than
          wrap: left as loose items on a wrapping line, the icon buttons drop to
          a line of their own and the header stands three rows tall. Held on one
          line, the wordmark's `truncate` is what gives instead — and with the
          social hub dropping out under 360px, measured, it never has to, down
          to 320px.

          From md up the box dissolves, so these become items of the header row
          again and can be ordered around the nav.
        */}
        <div className="flex w-full min-w-0 items-center gap-2 md:contents">
          {/*
            Equal side columns, so that what sits between them lands on the
            middle of the screen rather than on the middle of whatever the two
            of them happen to leave. The column is a wrapper rather than the
            link itself: stretching the link would hand a third of the header to
            a hit area that looks like blank space and quietly goes home.
          */}
          <div className="flex flex-1 items-center md:contents">
            <Link href="/" className="group flex items-center gap-2.5 md:gap-3">
              <span className="relative flex size-8 shrink-0 items-center justify-center border border-accent/50 bg-accent/10 transition-all duration-300 group-hover:border-accent group-hover:shadow-glow">
                <span className="block size-1.5 bg-accent transition-transform duration-300 group-hover:scale-150" />
                <span className="absolute inset-0 animate-breathe bg-accent/10" />
              </span>
              {/*
                The tracking leaves a gap trailing the final letter, which on a
                phone is the couple of pixels between fitting the name and
                ellipsing it. Pulling that phantom column back buys the room
                without moving a glyph; from md up there is space to spare.
              */}
              <span className="-me-[0.24em] truncate font-mono text-[0.8125rem] font-medium tracking-[0.24em] text-fg uppercase transition-all duration-300 group-hover:text-accent-soft group-hover:glow-text-soft md:me-0 md:text-sm md:tracking-[0.32em]">
                {siteConfig.name}
              </span>
            </Link>
          </div>

          {/*
            Unordered below md, so it stays the middle of the three items on the
            top row and the equal columns either side center it on the screen.
            From md up it jumps the nav to land past Downloads.

            Set small and tight while stacked, because the space it takes here
            is space the columns either side of it lose.
          */}
          <a
            href={APP_STORE_URL}
            target="_blank"
            rel="noopener noreferrer"
            // Names the destination, since "AudioZone" alone does not say that
            // this leaves the store for the App Store.
            aria-label="AudioZone on the App Store"
            className="shrink-0 border border-line bg-surface-2 px-2 py-1.5 font-mono text-[0.5625rem] tracking-[0.08em] text-fg-muted uppercase transition-all duration-200 hover:border-accent/60 hover:text-accent hover:shadow-glow active:translate-y-px md:order-3 md:px-2.5 md:text-[0.6875rem] md:tracking-[0.14em]"
          >
            AudioZone
          </a>

          {/*
            The matching column. `ml-auto` only takes over from md, where the
            row is a single line and this belongs hard against its right end;
            while stacked it would eat the free space the centering needs.
          */}
          <div className="flex flex-1 items-center justify-end gap-2 md:order-4 md:ml-auto md:flex-none md:gap-3">
            <StarredButton />
            <CartButton />
            {/*
              Gone entirely under 360px, where its 40px is the difference
              between the store's name reading "M3 Beatz" and reading "M3 …".
              It is the only thing in this row the footer also carries in full,
              so it is the one that can afford to go.
            */}
            <SocialButtons size="sm" collapseToHub className="hidden min-[360px]:flex" />
          </div>
        </div>

        {/*
          Below md this drops to its own full-width row rather than disappearing:
          on a phone the footer was previously the only way to reach these.
        */}
        <nav className="order-3 flex w-full items-center gap-1 border-t border-line/60 pt-1.5 md:order-2 md:ml-2 md:w-auto md:border-0 md:pt-0">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="group/nav relative flex-1 px-2 py-1.5 text-center font-mono text-[0.6875rem] tracking-[0.14em] text-fg-muted uppercase transition-colors duration-200 hover:text-accent-soft md:flex-none md:px-3 md:text-left md:tracking-[0.18em]"
            >
              {link.label}
              <span className="absolute inset-x-3 -bottom-0.5 h-px scale-x-0 bg-accent transition-transform duration-300 group-hover/nav:scale-x-100" />
            </Link>
          ))}
        </nav>
      </div>

      {/* Hairline that keeps the header feeling wired into the page. */}
      <span
        aria-hidden
        className="pointer-events-none absolute inset-x-0 -bottom-px h-px bg-gradient-to-r from-transparent via-accent/40 to-transparent"
      />
    </header>
  );
}
