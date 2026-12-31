import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CatalogBrowser } from "@/components/beats/CatalogBrowser";
import { browseBeats, getKeyFacets, getTagBySlug, getTagFacets } from "@/lib/beats/queries";
import { siteConfig } from "@/lib/config/site";

export const revalidate = 60;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const tag = await getTagBySlug(slug);
  if (!tag) return { title: "Tag not found" };

  return {
    title: `${tag.name} beats`,
    description: `${tag.name} instrumentals from ${siteConfig.name}. Preview and license instantly.`,
    alternates: { canonical: `/tags/${tag.slug}` },
  };
}

export default async function TagPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const tag = await getTagBySlug(slug);
  if (!tag) notFound();

  const [page, tags, keys] = await Promise.all([
    browseBeats({ tags: [tag.slug] }),
    getTagFacets(),
    getKeyFacets(),
  ]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="mb-6">
        <Link
          href="/"
          className="font-mono text-[0.6875rem] tracking-[0.14em] text-fg-dim uppercase transition-colors duration-200 hover:text-accent-soft"
        >
          &larr; All beats
        </Link>
        <h1 className="mt-3 font-mono text-2xl font-bold tracking-[0.04em] uppercase sm:text-3xl">
          <span className="text-gradient">{tag.name}</span>
        </h1>
      </div>

      <CatalogBrowser initialPage={page} tags={tags} keys={keys} initialTag={tag.slug} />
    </div>
  );
}
