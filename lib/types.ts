import type {
  BeatFileKind,
  BeatStatus,
  OrderStatus,
  PaymentProvider,
  TagKind,
} from "@/lib/supabase/database.types";

export type { BeatFileKind, BeatStatus, OrderStatus, PaymentProvider, TagKind };

export type TagSummary = {
  id: string;
  name: string;
  slug: string;
  kind: TagKind;
};

/** A purchasable license tier for one specific beat. */
export type LicenseOffer = {
  id: string;
  licenseTypeId: string;
  slug: string;
  name: string;
  summary: string | null;
  terms: string | null;
  priceCents: number;
  isExclusive: boolean;
  includedFormats: BeatFileKind[];
  sortOrder: number;
};

export type BeatSummary = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  bpm: number | null;
  musicalKey: string | null;
  coverUrl: string | null;
  previewUrl: string | null;
  durationSeconds: number | null;
  isFeatured: boolean;
  isSoldExclusive: boolean;
  playCount: number;
  currency: string;
  publishedAt: string | null;
  createdAt: string;
  tags: TagSummary[];
  /** Cheapest active tier, used for the "from $x" label. */
  priceFromCents: number | null;
  /** The tier a one-tap "add to crate" uses: the cheapest one still on offer. */
  cheapestLicenseId: string | null;
  licenseCount: number;
};

export type BeatDetail = BeatSummary & {
  licenses: LicenseOffer[];
};

export type BeatFile = {
  id: string;
  beatId: string;
  kind: BeatFileKind;
  storagePath: string;
  filename: string;
  sizeBytes: number | null;
  contentType: string | null;
};

/** Admin view of a beat: includes drafts, private files and tier wiring. */
export type AdminBeat = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  bpm: number | null;
  musicalKey: string | null;
  coverPath: string | null;
  previewPath: string | null;
  coverUrl: string | null;
  previewUrl: string | null;
  durationSeconds: number | null;
  status: BeatStatus;
  isFeatured: boolean;
  soldExclusiveAt: string | null;
  playCount: number;
  currency: string;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  tags: TagSummary[];
  files: BeatFile[];
  licenses: Array<{
    id: string;
    licenseTypeId: string;
    priceCents: number;
    isActive: boolean;
    fileIds: string[];
  }>;
};

export type LicenseType = {
  id: string;
  slug: string;
  name: string;
  summary: string | null;
  terms: string | null;
  defaultPriceCents: number;
  isExclusive: boolean;
  isActive: boolean;
  sortOrder: number;
};

export type OrderFileSnapshot = {
  path: string;
  filename: string;
  kind: BeatFileKind;
  sizeBytes?: number | null;
};

export type OrderItem = {
  id: string;
  beatId: string | null;
  beatSlug: string;
  beatTitle: string;
  licenseName: string;
  licenseTerms: string | null;
  unitPriceCents: number;
  quantity: number;
  files: OrderFileSnapshot[];
};

export type Order = {
  id: string;
  orderNumber: string;
  customerEmail: string;
  customerName: string | null;
  amountCents: number;
  currency: string;
  status: OrderStatus;
  provider: PaymentProvider;
  providerRef: string | null;
  paidAt: string | null;
  deliveredAt: string | null;
  refundedAt: string | null;
  createdAt: string;
  items: OrderItem[];
};

export type CatalogSort =
  | "relevance"
  | "shuffle"
  /** The order the caller supplied its beats in; starred beats, newest first. */
  | "given"
  | "newest"
  | "oldest"
  | "popular"
  /** Fewest plays first, which is the only order that surfaces the unheard. */
  | "least-played";

/** A tag offered as a filter, with how many published beats carry it. */
export type TagFacet = TagSummary & { beatCount: number };

/**
 * A key offered as a filter, with how many published beats are in it.
 *
 * Read from the catalogue rather than from a fixed list of every key, so the
 * filter only ever offers keys that lead somewhere.
 */
export type KeyFacet = { key: string; beatCount: number };

/** One page of the storefront grid. */
export type CatalogPage = {
  beats: BeatSummary[];
  /** Beats matching the current filters in total, not just on this page. */
  total: number;
  /** Index to ask for next; null once the last page has been served. */
  nextOffset: number | null;
};

export type CatalogQuery = {
  search?: string;
  tags?: string[];
  sort?: CatalogSort;
  offset?: number;
  limit?: number;
  /**
   * Keeps a shuffle stable across pages. Every page of one shuffle must be dealt
   * from the same order, or paging would repeat some beats and skip others.
   */
  seed?: string;
  /**
   * Narrows the search to these beats, in this order.
   *
   * Used by the starred view, whose list lives in the visitor's browser: handing
   * it over lets the catalogue answer for it with the same search and paging as
   * everywhere else.
   */
  ids?: string[];
  /**
   * Inclusive tempo bounds, either of which stands on its own.
   *
   * A beat with no BPM recorded falls outside any bound: it cannot be said to be
   * in range, and guessing wastes the time of somebody who asked for a tempo.
   */
  bpmMin?: number | null;
  bpmMax?: number | null;
  /** Keys to accept, matched case- and space-insensitively. Empty means any. */
  keys?: string[];
};
