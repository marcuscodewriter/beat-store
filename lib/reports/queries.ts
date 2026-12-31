import { createServerSupabase } from "@/lib/supabase/server";

/**
 * Reporting reads for the admin analytics page.
 *
 * Every number here is aggregated by Postgres — see `0014_reporting.sql`. None
 * of it is computed in JavaScript on purpose: pulling rows over the wire to
 * count them silently truncates at PostgREST's 1000-row ceiling, which is a
 * wrong answer rather than a slow one.
 */

/** Days of history, or `null` for the whole life of the store. */
export type ReportRange = 7 | 30 | 90 | null;

/**
 * Plays a beat needs before its conversion rate is shown. One play and one sale
 * is a 100% conversion rate and means nothing; this keeps that off the top of
 * the table. The dead-weight list uses a floor of 1 instead, because a beat with
 * a handful of plays and no sales is still worth seeing.
 */
export const MIN_PLAYS_FOR_RATE = 5;

export type ReportOverview = {
  plays: number;
  paidOrders: number;
  paidCents: number;
  unitsSold: number;
  pendingOrders: number;
  pendingCents: number;
  beatsPublished: number;
  beatsDraft: number;
  beatsWithSales: number;
};

export type BeatConversionRow = {
  beatId: string;
  slug: string;
  title: string;
  bpm: number | null;
  musicalKey: string | null;
  plays: number;
  unitsSold: number;
  revenueCents: number;
  /** Sales per hundred plays, to two decimals. */
  conversion: number;
};

export type GroupedConversionRow = {
  label: string;
  beats: number;
  plays: number;
  unitsSold: number;
  revenueCents: number;
  conversion: number;
};

export type ConversionReport = {
  overview: ReportOverview;
  topConverters: BeatConversionRow[];
  neverSold: BeatConversionRow[];
  byTag: GroupedConversionRow[];
  byTempo: GroupedConversionRow[];
  byKey: GroupedConversionRow[];
};

export type ReportResult =
  | { ok: true; report: ConversionReport }
  | { ok: false; error: string };

/** `null` stays null so the SQL reads it as "all time". */
function sinceDate(range: ReportRange): string | null {
  if (range === null) return null;
  const from = new Date(Date.now() - range * 24 * 60 * 60 * 1000);
  return from.toISOString().slice(0, 10);
}

const EMPTY_OVERVIEW: ReportOverview = {
  plays: 0,
  paidOrders: 0,
  paidCents: 0,
  unitsSold: 0,
  pendingOrders: 0,
  pendingCents: 0,
  beatsPublished: 0,
  beatsDraft: 0,
  beatsWithSales: 0,
};

export async function getConversionReport(range: ReportRange): Promise<ReportResult> {
  const supabase = await createServerSupabase();
  const since = sinceDate(range);

  const [overview, top, unsold, byTag, byTempo, byKey] = await Promise.all([
    supabase.rpc("report_overview", { since }),
    supabase.rpc("report_beat_conversion", {
      since,
      min_plays: MIN_PLAYS_FOR_RATE,
      only_unsold: false,
      row_limit: 20,
    }),
    supabase.rpc("report_beat_conversion", {
      since,
      min_plays: 1,
      only_unsold: true,
      row_limit: 20,
    }),
    supabase.rpc("report_conversion_by", { dimension: "tag", since, min_plays: 1 }),
    supabase.rpc("report_conversion_by", { dimension: "tempo", since, min_plays: 1 }),
    supabase.rpc("report_conversion_by", { dimension: "key", since, min_plays: 1 }),
  ]);

  /*
   * One message for the whole page rather than six half-broken tables. The
   * likeliest cause by far is that 0014 has not been applied, so the page says
   * so instead of rendering zeros that look like a store nobody visited.
   */
  const failure = [overview, top, unsold, byTag, byTempo, byKey].find((result) => result.error);
  if (failure?.error) return { ok: false, error: failure.error.message };

  return {
    ok: true,
    report: {
      overview: overview.data?.[0]
        ? {
            plays: overview.data[0].plays,
            paidOrders: overview.data[0].paid_orders,
            paidCents: overview.data[0].paid_cents,
            unitsSold: overview.data[0].units_sold,
            pendingOrders: overview.data[0].pending_orders,
            pendingCents: overview.data[0].pending_cents,
            beatsPublished: overview.data[0].beats_published,
            beatsDraft: overview.data[0].beats_draft,
            beatsWithSales: overview.data[0].beats_with_sales,
          }
        : EMPTY_OVERVIEW,
      topConverters: (top.data ?? []).map(mapBeatRow),
      neverSold: (unsold.data ?? []).map(mapBeatRow),
      byTag: (byTag.data ?? []).map(mapGroupRow),
      byTempo: (byTempo.data ?? []).map(mapGroupRow),
      byKey: (byKey.data ?? []).map(mapGroupRow),
    },
  };
}

function mapBeatRow(row: {
  beat_id: string;
  slug: string;
  title: string;
  bpm: number | null;
  musical_key: string | null;
  plays: number;
  units_sold: number;
  revenue_cents: number;
  conversion: number;
}): BeatConversionRow {
  return {
    beatId: row.beat_id,
    slug: row.slug,
    title: row.title,
    bpm: row.bpm,
    musicalKey: row.musical_key,
    plays: row.plays,
    unitsSold: row.units_sold,
    revenueCents: row.revenue_cents,
    conversion: Number(row.conversion),
  };
}

function mapGroupRow(row: {
  label: string;
  beats: number;
  plays: number;
  units_sold: number;
  revenue_cents: number;
  conversion: number;
}): GroupedConversionRow {
  return {
    label: row.label,
    beats: row.beats,
    plays: row.plays,
    unitsSold: row.units_sold,
    revenueCents: row.revenue_cents,
    conversion: Number(row.conversion),
  };
}

/**
 * Headline counts for the overview page, from the same SQL the analytics page
 * uses so the two never disagree. Two calls because the page shows all-time
 * revenue beside a 30-day figure.
 */
export async function getOverviewTotals(): Promise<{
  allTime: ReportOverview;
  last30: ReportOverview;
} | null> {
  const supabase = await createServerSupabase();

  const [allTime, last30] = await Promise.all([
    supabase.rpc("report_overview", { since: null }),
    supabase.rpc("report_overview", { since: sinceDate(30) }),
  ]);

  if (allTime.error || last30.error) return null;

  const read = (row: (typeof allTime.data)[number] | undefined): ReportOverview =>
    row
      ? {
          plays: row.plays,
          paidOrders: row.paid_orders,
          paidCents: row.paid_cents,
          unitsSold: row.units_sold,
          pendingOrders: row.pending_orders,
          pendingCents: row.pending_cents,
          beatsPublished: row.beats_published,
          beatsDraft: row.beats_draft,
          beatsWithSales: row.beats_with_sales,
        }
      : EMPTY_OVERVIEW;

  return { allTime: read(allTime.data?.[0]), last30: read(last30.data?.[0]) };
}
