import { createPublicClient } from "@/lib/supabase/public";

export type HomeHero = {
  eyebrow: string;
  title: string;
  subtitle: string;
};

const HERO_KEY = "home_hero";

/**
 * Empty on purpose.
 *
 * The catalogue is the pitch, so the home page leads with beats and no headline
 * at all. Anything typed into /admin/settings appears above the grid; leaving
 * the fields blank leaves the page wordless.
 */
const fallbackHero: HomeHero = { eyebrow: "", title: "", subtitle: "" };

/** Hero copy is editable from /admin/settings; fall back to the built-in text. */
export async function getHomeHero(): Promise<HomeHero> {
  try {
    const supabase = createPublicClient();
    const { data } = await supabase
      .from("site_settings")
      .select("value")
      .eq("key", HERO_KEY)
      .maybeSingle();

    const value = data?.value;
    if (!value || typeof value !== "object" || Array.isArray(value)) return fallbackHero;

    const record = value as Record<string, unknown>;
    return {
      eyebrow: typeof record.eyebrow === "string" ? record.eyebrow : fallbackHero.eyebrow,
      title: typeof record.title === "string" ? record.title : fallbackHero.title,
      subtitle: typeof record.subtitle === "string" ? record.subtitle : fallbackHero.subtitle,
    };
  } catch {
    return fallbackHero;
  }
}

export { HERO_KEY };
