import { optionalEnv } from "@/lib/config/env";

/**
 * Nothing here is rendered as body copy.
 *
 * The tagline and description exist for the places a page has to describe
 * itself to something other than a visitor: the browser tab, search results and
 * link previews. On the page itself the beats speak for themselves, so keep
 * these plain and factual rather than promotional.
 */
export const siteConfig = {
  name: "M3 Beatz",
  tagline: "Beatstore",
  description:
    "Beatz by M3",
};

export type SocialLink = {
  key: "instagram" | "tiktok" | "x" | "youtube" | "soundcloud" | "linktree";
  label: string;
  href: string;
};

/**
 * Read on the server so the URLs can live in plain (non-public) env vars.
 * A platform with no configured URL is simply not rendered.
 *
 * Order is the order they appear everywhere. Linktree goes last on purpose: it
 * leads to all of these rather than being one of them, which is also why it is
 * the one the header keeps when there is no room for the rest.
 */
export function getSocialLinks(): SocialLink[] {
  const entries: Array<[SocialLink["key"], string, string | undefined]> = [
    ["instagram", "Instagram", optionalEnv("IG_URL")],
    ["tiktok", "TikTok", optionalEnv("TIKTOK_URL")],
    ["x", "X", optionalEnv("X_URL")],
    ["youtube", "YouTube", optionalEnv("YOUTUBE_URL")],
    ["soundcloud", "SoundCloud", optionalEnv("SOUNDCLOUD_URL")],
    ["linktree", "Linktree", optionalEnv("LINKTREE_URL")],
  ];

  return entries
    .filter((entry): entry is [SocialLink["key"], string, string] => Boolean(entry[2]))
    .map(([key, label, href]) => ({ key, label, href }));
}
