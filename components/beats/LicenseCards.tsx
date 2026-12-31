import Link from "next/link";
import { AddToCartButton } from "@/components/cart/AddToCartButton";
import { ArrowRightIcon, CheckIcon } from "@/components/icons";
import { Pill } from "@/components/ui/Pill";
import type { BeatDetail, LicenseOffer } from "@/lib/types";
import { formatPrice } from "@/lib/utils";

const formatLabels: Record<string, string> = {
  mp3: "MP3",
  wav: "WAV",
  stems: "Stems",
  other: "Extras",
};

function Row({ offer, beat, best }: { offer: LicenseOffer; beat: BeatDetail; best: boolean }) {
  return (
    <div className="group surface-card card-live sweep flex flex-col gap-3 p-4">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-mono text-sm tracking-[0.14em] text-fg uppercase transition-colors duration-200 group-hover:text-accent-soft">
              {offer.name}
            </p>
            {offer.isExclusive ? <Pill tone="volt">Exclusive</Pill> : null}
            {best ? <Pill tone="accent">Most taken</Pill> : null}
          </div>
          {offer.summary ? <p className="mt-1.5 text-xs text-fg-muted">{offer.summary}</p> : null}
        </div>
        <p className="shrink-0 font-mono text-lg text-accent transition-all duration-200 group-hover:glow-text">
          {formatPrice(offer.priceCents, beat.currency)}
        </p>
      </div>

      {offer.includedFormats.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {offer.includedFormats.map((format) => (
            <span
              key={format}
              className="inline-flex items-center gap-1 border border-line bg-surface-2 px-2 py-0.5 font-mono text-[10px] tracking-[0.1em] text-fg-muted uppercase"
            >
              <CheckIcon className="size-3 text-accent" />
              {formatLabels[format] ?? format}
            </span>
          ))}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <AddToCartButton beatSlug={beat.slug} licenseId={offer.id} licenseName={offer.name} />
        <Link
          href={`/checkout/${beat.slug}?license=${offer.id}`}
          className="group/buy inline-flex h-9 items-center gap-1.5 border border-accent/50 bg-accent/10 px-3 font-mono text-[0.6875rem] tracking-[0.14em] text-accent uppercase transition-all duration-200 hover:bg-accent hover:text-ink hover:shadow-glow active:translate-y-px"
        >
          Buy now
          <ArrowRightIcon className="size-3.5 transition-transform duration-200 group-hover/buy:translate-x-0.5" />
        </Link>
      </div>
    </div>
  );
}

export function LicenseCards({ beat }: { beat: BeatDetail }) {
  if (beat.isSoldExclusive) {
    return (
      <div className="surface-card border-volt/40 bg-volt/[0.06] p-5">
        <p className="label-mono text-volt-soft">Exclusive rights sold</p>
        <p className="mt-1 text-sm text-fg-muted">
          This beat was licensed exclusively and is no longer for sale. Browse the rest of the
          catalog for something similar.
        </p>
      </div>
    );
  }

  if (beat.licenses.length === 0) {
    return (
      <div className="surface-card p-5">
        <p className="text-sm text-fg-muted">
          Pricing for this beat is not published yet. Check back soon.
        </p>
      </div>
    );
  }

  // The cheapest non-exclusive tier is the one most people take.
  const popular = beat.licenses
    .filter((offer) => !offer.isExclusive)
    .sort((a, b) => a.priceCents - b.priceCents)[1];

  return (
    <div className="space-y-3">
      {beat.licenses.map((offer) => (
        <Row key={offer.id} offer={offer} beat={beat} best={offer.id === popular?.id} />
      ))}
    </div>
  );
}
