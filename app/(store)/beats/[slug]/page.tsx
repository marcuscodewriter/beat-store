import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BeatPlayerPanel } from "@/components/beats/BeatPlayerPanel";
import { LicenseCards } from "@/components/beats/LicenseCards";
import { Pill } from "@/components/ui/Pill";
import { MailIcon } from "@/components/icons";
import { getBeatBySlug, getPublishedBeatSlugs } from "@/lib/beats/queries";
import { absoluteUrl } from "@/lib/config/env";
import { siteConfig } from "@/lib/config/site";
import { formatDuration, formatPrice } from "@/lib/utils";

export const revalidate = 60;

export async function generateStaticParams() {
  const slugs = await getPublishedBeatSlugs();
  return slugs.slice(0, 100).map(({ slug }) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const beat = await getBeatBySlug(slug).catch(() => null);
  if (!beat) return { title: "Beat not found" };

  const details = [beat.bpm ? `${beat.bpm} BPM` : null, beat.musicalKey]
    .filter(Boolean)
    .join(" · ");
  const price =
    beat.priceFromCents !== null ? ` Licenses from ${formatPrice(beat.priceFromCents)}.` : "";

  const description =
    beat.description?.slice(0, 200) ??
    `${beat.title}${details ? ` — ${details}` : ""}.${price} Instant delivery by email.`;

  return {
    title: beat.title,
    description,
    alternates: { canonical: `/beats/${beat.slug}` },
    openGraph: {
      type: "music.song",
      title: `${beat.title} — ${siteConfig.name}`,
      description,
      url: `/beats/${beat.slug}`,
    },
    twitter: { card: "summary_large_image", title: beat.title, description },
  };
}

export default async function BeatPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const beat = await getBeatBySlug(slug).catch(() => null);
  if (!beat) notFound();

  // Lets search engines show the price and availability directly in results.
  const productSchema = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: beat.title,
    description: beat.description ?? `${beat.title} instrumental by ${siteConfig.name}`,
    ...(beat.coverUrl ? { image: beat.coverUrl } : {}),
    brand: { "@type": "Brand", name: siteConfig.name },
    url: absoluteUrl(`/beats/${beat.slug}`),
    offers: beat.licenses.map((license) => ({
      "@type": "Offer",
      name: license.name,
      price: (license.priceCents / 100).toFixed(2),
      priceCurrency: beat.currency.toUpperCase(),
      availability: beat.isSoldExclusive
        ? "https://schema.org/SoldOut"
        : "https://schema.org/InStock",
      url: absoluteUrl(`/checkout/${beat.slug}?license=${license.id}`),
    })),
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(productSchema) }}
      />
      <Link
        href="/"
        className="font-mono text-[0.6875rem] tracking-[0.14em] text-fg-dim uppercase transition-colors duration-200 hover:text-accent-soft"
      >
        &larr; All beats
      </Link>

      <div className="mt-5 grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-6">
          <header className="space-y-3">
            <h1 className="font-mono text-2xl font-bold tracking-[0.02em] uppercase sm:text-4xl">
              {beat.title}
            </h1>
            <div className="flex flex-wrap items-center gap-2 font-mono text-xs tracking-[0.12em] text-fg-muted uppercase">
              {beat.bpm ? <span>{beat.bpm} BPM</span> : null}
              {beat.bpm && beat.musicalKey ? <span className="text-fg-dim">·</span> : null}
              {beat.musicalKey ? <span>{beat.musicalKey}</span> : null}
              {beat.durationSeconds ? (
                <>
                  <span className="text-fg-dim">·</span>
                  <span>{formatDuration(beat.durationSeconds)}</span>
                </>
              ) : null}
              {beat.playCount > 0 ? (
                <>
                  <span className="text-fg-dim">·</span>
                  <span>{beat.playCount.toLocaleString("en-US")} plays</span>
                </>
              ) : null}
            </div>

            {beat.tags.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {beat.tags.map((tag) => (
                  <Link key={tag.id} href={`/tags/${tag.slug}`}>
                    <Pill className="transition-all duration-200 hover:border-accent/60 hover:bg-accent/10 hover:text-accent">
                      {tag.name}
                    </Pill>
                  </Link>
                ))}
              </div>
            ) : null}
          </header>

          <BeatPlayerPanel beat={beat} />

          {beat.description ? (
            <p className="whitespace-pre-line text-sm leading-relaxed text-fg-muted">
              {beat.description}
            </p>
          ) : null}
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <h2 className="font-mono text-sm tracking-[0.16em] text-fg uppercase">License</h2>

          <LicenseCards beat={beat} />

          {/*
            The one thing a buyer cannot work out from the page: what actually
            happens after paying, and where the tiers are spelled out.
          */}
          <p className="flex items-center gap-1.5 text-xs text-fg-dim">
            <MailIcon className="size-3.5 shrink-0" />
            Emailed after payment ·{" "}
            <Link href="/licenses" className="text-accent-soft hover:underline">
              Compare
            </Link>
          </p>
        </aside>
      </div>
    </div>
  );
}
