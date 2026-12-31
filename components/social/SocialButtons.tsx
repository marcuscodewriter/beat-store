import { getSocialLinks, type SocialLink } from "@/lib/config/site";
import {
  InstagramIcon,
  LinktreeIcon,
  SoundCloudIcon,
  TikTokIcon,
  XIcon,
  YouTubeIcon,
} from "@/components/icons";
import { cn } from "@/lib/utils";

// Every key in SocialLink needs an entry: a missing one renders `undefined` as a
// component, which throws and takes down the header and footer on every page.
const icons: Record<SocialLink["key"], typeof InstagramIcon> = {
  instagram: InstagramIcon,
  tiktok: TikTokIcon,
  x: XIcon,
  youtube: YouTubeIcon,
  soundcloud: SoundCloudIcon,
  linktree: LinktreeIcon,
};

export function SocialButtons({
  className,
  size = "md",
  collapseToHub = false,
}: {
  className?: string;
  size?: "sm" | "md";
  /**
   * Below lg, show only the one button that leads to the others.
   *
   * For the header, where from md these share a row with the logo, the nav, the
   * app chip, the cart and the starred list. Measured, that row has about 50px
   * spare at md, and the five hidden buttons want 200; lg is the first
   * breakpoint with room for them, and has about 105px left over.
   *
   * Nothing is unreachable while collapsed — the hub leads to all of them in one
   * tap, and the footer still lists every account in full.
   */
  collapseToHub?: boolean;
}) {
  const links = getSocialLinks();
  if (links.length === 0) return null;

  const box = size === "sm" ? "size-8" : "size-10";
  const glyph = size === "sm" ? "size-4" : "size-[18px]";

  // Linktree exists to be this. Without one configured the first link stands in,
  // so a collapsed header is never left with no way out to anything.
  const hub = links.find((link) => link.key === "linktree") ?? links[0];

  return (
    <div className={cn("flex items-center gap-2", className)}>
      {links.map((link) => {
        const Glyph = icons[link.key];
        return (
          <a
            key={link.key}
            href={link.href}
            target="_blank"
            rel="noopener noreferrer me"
            aria-label={link.label}
            title={link.label}
            className={cn(
              "flex items-center justify-center border border-line bg-surface-2 text-fg-muted transition-all duration-200",
              "hover:-translate-y-0.5 hover:border-accent/60 hover:text-accent hover:shadow-glow",
              box,
              collapseToHub && link.key !== hub.key && "hidden lg:flex"
            )}
          >
            <Glyph className={glyph} />
          </a>
        );
      })}
    </div>
  );
}
