import { Analytics } from "@vercel/analytics/next";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { CartProvider } from "@/components/cart/CartProvider";
import { LyricsProvider } from "@/components/lyrics/LyricsProvider";
import { MatrixRain } from "@/components/layout/MatrixRain";
import { PlayerProvider } from "@/components/player/PlayerProvider";
import { StarredProvider } from "@/components/starred/StarredProvider";
import { TermsGate } from "@/components/legal/TermsGate";

export default function StoreLayout({ children }: { children: React.ReactNode }) {
  return (
    <CartProvider>
      {/* Outside the header, whose star button carries the count. */}
      <StarredProvider>
        {/* Outside the player, because the player bar carries a lyrics button. */}
        <LyricsProvider>
          <PlayerProvider>
            {/*
              Full-viewport rather than boxed into the hero, so the room-tone runs
              edge to edge behind everything instead of stopping at the content
              margin. Fixed, so it stays put while the page scrolls, and first in
              the tree so the header, content and footer all paint over it.
            */}
            <MatrixRain className="pointer-events-none fixed inset-0 size-full opacity-[0.10] [-webkit-mask-image:linear-gradient(to_bottom,#000_0%,#000_55%,rgb(0_0_0/0.4)_100%)] [mask-image:linear-gradient(to_bottom,#000_0%,#000_55%,rgb(0_0_0/0.4)_100%)]" />
            <SiteHeader />
            <main>{children}</main>
            <SiteFooter />
            {/* Room for the fixed player bar, which is a row taller on a phone. */}
            <div className="h-32 sm:h-20" aria-hidden />
            {/*
              In the layout rather than on the home page: most visitors arrive on a
              shared beat link, and they are the ones who need telling that the
              preview is not free to take.
            */}
            <TermsGate />
            {/*
              In the store layout rather than the root one, so /admin is not
              measured. Every customer-facing route lives under (store), and
              leaving your own browsing out of the numbers matters more than
              counting the handful of hits on the global 404 — you will be the
              heaviest visitor this site ever has.

              Cookieless, which is the reason for choosing it: no cookie means
              no consent banner in front of somebody who came to listen.
            */}
            <Analytics />
          </PlayerProvider>
        </LyricsProvider>
      </StarredProvider>
    </CartProvider>
  );
}
