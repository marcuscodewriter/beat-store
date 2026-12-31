import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckoutForm } from "@/components/checkout/CheckoutForm";
import { Pill } from "@/components/ui/Pill";
import { CheckIcon, MusicIcon } from "@/components/icons";
import { getBeatBySlug } from "@/lib/beats/queries";
import { readRememberedBuyer } from "@/lib/checkout/buyer";
import { listAvailableProviders } from "@/lib/payments";
import { formatPrice } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Checkout",
  robots: { index: false, follow: false },
};

const formatLabels: Record<string, string> = {
  mp3: "MP3",
  wav: "WAV",
  stems: "Stem pack",
  other: "Extras",
};

export default async function CheckoutPage({
  params,
  searchParams,
}: {
  params: Promise<{ beatSlug: string }>;
  searchParams: Promise<{ license?: string; cancelled?: string }>;
}) {
  const [{ beatSlug }, { license, cancelled }] = await Promise.all([params, searchParams]);

  const beat = await getBeatBySlug(beatSlug).catch(() => null);
  if (!beat) notFound();

  // Fall back to the cheapest tier if the link did not name one.
  const offer =
    beat.licenses.find((entry) => entry.id === license) ??
    [...beat.licenses].sort((a, b) => a.priceCents - b.priceCents)[0];

  if (!offer || beat.isSoldExclusive) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center sm:px-6">
        <h1 className="font-mono text-2xl font-bold tracking-[0.08em] uppercase">Not available</h1>
        <p className="mt-2 text-sm text-fg-muted">
          {beat.isSoldExclusive
            ? "This beat was sold exclusively and is no longer for sale."
            : "There is no license on offer for this beat yet."}
        </p>
        <Link href="/" className="mt-6 inline-block text-sm text-accent-soft hover:underline">
          Browse other beats
        </Link>
      </div>
    );
  }

  const providers = listAvailableProviders();
  const buyer = await readRememberedBuyer();

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <Link
        href={`/beats/${beat.slug}`}
        className="font-mono text-[0.6875rem] tracking-[0.14em] text-fg-dim uppercase transition-colors duration-200 hover:text-accent-soft"
      >
        &larr; Back to {beat.title}
      </Link>

      <h1 className="mt-4 font-mono text-2xl font-bold tracking-[0.08em] uppercase sm:text-3xl">
        Checkout
      </h1>

      {cancelled ? (
        <p className="mt-4 border border-warn/40 bg-warn/10 px-3 py-2 text-sm text-warn">
          That payment was canceled. Nothing was charged — you can try again below.
        </p>
      ) : null}

      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="order-2 lg:order-1">
          <CheckoutForm
            items={[{ beatSlug: beat.slug, licenseId: offer.id }]}
            totalCents={offer.priceCents}
            currency={beat.currency}
            providers={providers}
            origin="beat"
            defaultEmail={buyer.email}
            defaultName={buyer.name}
          />
        </div>

        <aside className="order-1 space-y-4 lg:order-2">
          <div className="surface-card overflow-hidden">
            <div className="flex gap-3 p-4">
              {beat.coverUrl ? (
                <Image
                  src={beat.coverUrl}
                  alt=""
                  width={64}
                  height={64}
                  unoptimized
                  className="size-16 shrink-0 border border-line object-cover"
                />
              ) : (
                <span className="flex size-16 shrink-0 items-center justify-center border border-line bg-surface-2 text-fg-dim">
                  <MusicIcon className="size-5" />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate font-mono text-sm text-fg">{beat.title}</p>
                <p className="mt-0.5 font-mono text-[10px] tracking-[0.14em] text-fg-dim uppercase">
                  {[beat.bpm ? `${beat.bpm} BPM` : null, beat.musicalKey]
                    .filter(Boolean)
                    .join(" / ")}
                </p>
                <div className="mt-2 flex items-center gap-2">
                  <Pill tone="accent">{offer.name}</Pill>
                  {offer.isExclusive ? <Pill tone="volt">Exclusive</Pill> : null}
                </div>
              </div>
            </div>

            <div className="border-t border-line bg-surface-2/40 px-4 py-3">
              <div className="flex items-baseline justify-between">
                <span className="label-mono text-fg-dim">Total</span>
                <span className="font-mono text-xl font-bold text-accent glow-text-soft">
                  {formatPrice(offer.priceCents, beat.currency)}
                </span>
              </div>
            </div>
          </div>

          <div className="surface-card space-y-2.5 p-4">
            <p className="label-mono text-fg-dim">What you get</p>
            <ul className="space-y-1.5">
              {offer.includedFormats.map((format) => (
                <li key={format} className="flex items-center gap-2 text-sm text-fg-muted">
                  <CheckIcon className="size-3.5 shrink-0 text-accent" />
                  {formatLabels[format] ?? format}
                </li>
              ))}
              <li className="flex items-center gap-2 text-sm text-fg-muted">
                <CheckIcon className="size-3.5 shrink-0 text-mint" />
                License agreement by email
              </li>
              <li className="flex items-center gap-2 text-sm text-fg-muted">
                <CheckIcon className="size-3.5 shrink-0 text-mint" />
                Instant download link
              </li>
            </ul>
          </div>

          {offer.terms ? (
            <details className="surface-card p-4">
              <summary className="cursor-pointer text-xs font-medium tracking-wide text-fg-muted">
                Read the {offer.name} terms
              </summary>
              <p className="mt-3 whitespace-pre-line text-xs leading-relaxed text-fg-dim">
                {offer.terms}
              </p>
            </details>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
