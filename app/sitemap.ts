import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/config/env";
import { getPublishedBeatSlugs } from "@/lib/beats/queries";
import { createPublicClient } from "@/lib/supabase/public";

async function getTagSlugs(): Promise<string[]> {
  try {
    const supabase = createPublicClient();
    const { data } = await supabase.from("tags").select("slug").limit(500);
    return (data ?? []).map((row) => row.slug);
  } catch {
    return [];
  }
}

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [beats, tags] = await Promise.all([getPublishedBeatSlugs(), getTagSlugs()]);

  return [
    { url: absoluteUrl("/"), changeFrequency: "daily", priority: 1 },
    { url: absoluteUrl("/licenses"), changeFrequency: "monthly", priority: 0.5 },
    { url: absoluteUrl("/terms"), changeFrequency: "yearly", priority: 0.2 },
    { url: absoluteUrl("/privacy"), changeFrequency: "yearly", priority: 0.2 },
    ...beats.map((beat) => ({
      url: absoluteUrl(`/beats/${beat.slug}`),
      lastModified: new Date(beat.updatedAt),
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
    ...tags.map((slug) => ({
      url: absoluteUrl(`/tags/${slug}`),
      changeFrequency: "weekly" as const,
      priority: 0.4,
    })),
  ];
}
