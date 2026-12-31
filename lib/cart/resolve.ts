import { getBeatsBySlugs } from "@/lib/beats/queries";
import type { BeatDetail, LicenseOffer } from "@/lib/types";

export type CartRequestItem = {
  beatSlug: string;
  licenseId: string;
};

export type ResolvedCartLine = {
  beatSlug: string;
  beatTitle: string;
  coverUrl: string | null;
  bpm: number | null;
  musicalKey: string | null;
  currency: string;
  /** The tier currently chosen for this beat. */
  license: LicenseOffer;
  /** Every tier still on offer, so the cart can switch without a page load. */
  options: LicenseOffer[];
};

export type DroppedCartLine = {
  beatSlug: string;
  reason: string;
};

export type ResolvedCart = {
  lines: ResolvedCartLine[];
  /** Entries the visitor still has stored that can no longer be bought. */
  dropped: DroppedCartLine[];
  subtotalCents: number;
  currency: string;
};

/**
 * One beat may only appear once. The last entry wins, matching the client rule
 * that choosing another tier for a beat replaces the one already in the cart.
 */
export function dedupeByBeat(items: CartRequestItem[]): CartRequestItem[] {
  const byBeat = new Map<string, CartRequestItem>();
  for (const item of items) byBeat.set(item.beatSlug, item);
  return [...byBeat.values()];
}

/**
 * Turns stored beat/license ids into priced lines.
 *
 * Prices, names and terms always come from the database, never from the client,
 * so a cart edited in devtools cannot set its own total. Anything no longer
 * purchasable is reported in `dropped` rather than silently vanishing, so the
 * cart can tell the visitor why it went away.
 */
export async function resolveCart(items: CartRequestItem[]): Promise<ResolvedCart> {
  const wanted = dedupeByBeat(items);
  if (wanted.length === 0) {
    return { lines: [], dropped: [], subtotalCents: 0, currency: "USD" };
  }

  const beats = await getBeatsBySlugs(wanted.map((item) => item.beatSlug));
  const bySlug = new Map<string, BeatDetail>(beats.map((beat) => [beat.slug, beat]));

  const lines: ResolvedCartLine[] = [];
  const dropped: DroppedCartLine[] = [];

  for (const item of wanted) {
    const beat = bySlug.get(item.beatSlug);

    if (!beat) {
      // Only the slug was ever stored, so that is the best name available for a
      // beat that has since been deleted or unpublished.
      dropped.push({
        beatSlug: item.beatSlug,
        reason: `“${item.beatSlug}” is no longer available.`,
      });
      continue;
    }

    if (beat.isSoldExclusive) {
      dropped.push({ beatSlug: beat.slug, reason: `“${beat.title}” was sold exclusively.` });
      continue;
    }

    if (beat.licenses.length === 0) {
      dropped.push({ beatSlug: beat.slug, reason: `“${beat.title}” has no license on offer.` });
      continue;
    }

    // A tier can be retired or repriced between adding and checking out, so fall
    // back to the cheapest remaining tier rather than dropping the whole line.
    const license =
      beat.licenses.find((offer) => offer.id === item.licenseId) ?? beat.licenses[0];
    if (!license) {
      dropped.push({ beatSlug: beat.slug, reason: `“${beat.title}” has no license on offer.` });
      continue;
    }

    lines.push({
      beatSlug: beat.slug,
      beatTitle: beat.title,
      coverUrl: beat.coverUrl,
      bpm: beat.bpm,
      musicalKey: beat.musicalKey,
      currency: beat.currency,
      license,
      options: beat.licenses,
    });
  }

  // Every provider charges in one currency per order. Mixed-currency beats are
  // not something the store sets up today, but if it ever does, the odd ones out
  // are held back rather than quietly converted.
  const currency = lines[0]?.currency ?? "USD";
  const payable = lines.filter((line) => {
    if (line.currency === currency) return true;
    dropped.push({
      beatSlug: line.beatSlug,
      reason: `“${line.beatTitle}” is priced in ${line.currency} and has to be bought separately.`,
    });
    return false;
  });

  return {
    lines: payable,
    dropped,
    subtotalCents: payable.reduce((total, line) => total + line.license.priceCents, 0),
    currency,
  };
}
