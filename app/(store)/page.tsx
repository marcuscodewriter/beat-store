import type { Metadata } from "next";
import { CatalogBrowser } from "@/components/beats/CatalogBrowser";
import { SetupNotice } from "@/components/layout/SetupNotice";
import { browseBeats, getKeyFacets, getTagFacets } from "@/lib/beats/queries";
import { getHomeHero } from "@/lib/settings/queries";
import type { CatalogPage, KeyFacet, TagFacet } from "@/lib/types";

export const revalidate = 60;

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

export default async function HomePage() {
  const hero = await getHomeHero();

  let page: CatalogPage = { beats: [], total: 0, nextOffset: null };
  let tags: TagFacet[] = [];
  let keys: KeyFacet[] = [];
  let failure: string | null = null;

  try {
    [page, tags, keys] = await Promise.all([browseBeats(), getTagFacets(), getKeyFacets()]);
  } catch (cause) {
    // Missing credentials or an unapplied migration: show setup guidance rather
    // than failing the build or the page.
    console.error("Catalogue unavailable", cause);
    failure = cause instanceof Error ? cause.message : "Unknown error";
  }

  // Optional by design: the beats are the pitch. Anything here is whatever was
  // typed into /admin/settings, and nothing renders when that is left empty.
  const hasHero = Boolean(hero.title || hero.subtitle || hero.eyebrow);

  return (
    <div className="mx-auto max-w-6xl px-4 pt-8 pb-8 sm:px-6">
      {hasHero ? (
        <section className="relative max-w-2xl animate-rise pb-10">
          {hero.eyebrow ? (
            <p className="mb-5 inline-flex items-center gap-2.5 border border-accent/30 bg-accent/[0.06] px-3 py-1.5 font-mono text-[0.6875rem] tracking-[0.24em] text-accent-soft uppercase">
              <span className="relative flex size-1.5">
                <span className="absolute inset-0 animate-ping rounded-full bg-accent opacity-75" />
                <span className="relative size-1.5 rounded-full bg-accent" />
              </span>
              {hero.eyebrow}
            </p>
          ) : null}

          {hero.title ? (
            <h1 className="text-balance font-mono text-3xl leading-[1.1] font-bold tracking-tight uppercase sm:text-4xl">
              <span className="text-gradient">{hero.title}</span>
            </h1>
          ) : null}

          {hero.subtitle ? (
            <p className="mt-4 max-w-xl text-pretty text-sm leading-relaxed text-fg-muted">
              {hero.subtitle}
            </p>
          ) : null}
        </section>
      ) : (
        // The page still needs a heading for screen readers and search engines,
        // even with nothing to say out loud.
        <h1 className="sr-only">Beats</h1>
      )}

      {failure ? <SetupNotice reason={failure} /> : null}

      <section id="catalog">
        {failure ? null : <CatalogBrowser initialPage={page} tags={tags} keys={keys} />}
      </section>
    </div>
  );
}
