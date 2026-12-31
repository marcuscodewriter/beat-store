import type { Metadata } from "next";
import { StarredBrowser } from "@/components/starred/StarredBrowser";
import { getKeyFacets, getTagFacets } from "@/lib/beats/queries";
import type { KeyFacet, TagFacet } from "@/lib/types";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Starred",
  // A list held in one browser is nothing for a crawler to index.
  robots: { index: false, follow: true },
};

export default async function StarredPage() {
  let tags: TagFacet[] = [];
  let keys: KeyFacet[] = [];

  try {
    [tags, keys] = await Promise.all([getTagFacets(), getKeyFacets()]);
  } catch (cause) {
    // The filters are a convenience here; the list itself is client-side.
    console.error("Tag filters unavailable", cause);
  }

  return (
    <div className="mx-auto max-w-6xl px-4 pt-8 pb-8 sm:px-6">
      <h1 className="font-mono text-2xl font-bold tracking-[0.06em] uppercase sm:text-3xl">
        Starred
      </h1>
      <p className="mt-2 text-sm text-fg-muted">Saved in this browser.</p>

      <section className="mt-6">
        <StarredBrowser tags={tags} keys={keys} />
      </section>
    </div>
  );
}
