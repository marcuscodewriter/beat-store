import Link from "next/link";
import { EmptyState, StatCard } from "@/components/admin/StatCard";
import {
  MIN_PLAYS_FOR_RATE,
  getConversionReport,
  type BeatConversionRow,
  type GroupedConversionRow,
  type ReportRange,
} from "@/lib/reports/queries";
import { cn, formatPrice } from "@/lib/utils";

const RANGES = [
  { key: "7", label: "7 days", range: 7 as ReportRange },
  { key: "30", label: "30 days", range: 30 as ReportRange },
  { key: "90", label: "90 days", range: 90 as ReportRange },
  { key: "all", label: "All time", range: null as ReportRange },
] as const;

function count(value: number) {
  return value.toLocaleString("en-US");
}

function percent(value: number) {
  return `${value.toFixed(2)}%`;
}

/** The tempo and key of a beat, for the line under its title. */
function beatMeta(row: BeatConversionRow) {
  return [row.bpm ? `${row.bpm} BPM` : null, row.musicalKey].filter(Boolean).join(" · ") || "—";
}

export default async function AdminAnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string }>;
}) {
  const { range: requested } = await searchParams;
  const active = RANGES.find((option) => option.key === requested) ?? RANGES[1];
  const result = await getConversionReport(active.range);

  if (!result.ok) {
    return (
      <div className="space-y-6">
        <Header activeKey={active.key} />
        <div className="surface-card border-warn/40 bg-warn/[0.04] p-5">
          <p className="label-mono text-warn">Reporting unavailable</p>
          <p className="mt-2 font-mono text-xs break-words text-fg-dim">{result.error}</p>
          <p className="mt-2 text-sm leading-relaxed text-fg-muted">
            Apply <code className="text-xs text-accent-soft">supabase/migrations/0014_reporting.sql</code>{" "}
            and reload. Nothing else on the site depends on it.
          </p>
        </div>
      </div>
    );
  }

  const { overview, topConverters, neverSold, byTag, byTempo, byKey } = result.report;
  const conversion = overview.plays === 0 ? 0 : (overview.unitsSold / overview.plays) * 100;

  return (
    <div className="space-y-8">
      <Header activeKey={active.key} />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Plays"
          value={count(overview.plays)}
          detail="Preview starts on published beats"
        />
        <StatCard
          label="Sold"
          value={count(overview.unitsSold)}
          detail={`Across ${count(overview.beatsWithSales)} beat${
            overview.beatsWithSales === 1 ? "" : "s"
          }`}
        />
        <StatCard
          label="Play to sale"
          value={percent(conversion)}
          detail="Licenses sold per hundred plays"
        />
        <StatCard
          label="Revenue"
          value={formatPrice(overview.paidCents)}
          detail={`${count(overview.paidOrders)} paid order${
            overview.paidOrders === 1 ? "" : "s"
          }`}
        />
      </div>

      {overview.pendingOrders > 0 ? (
        <p className="surface-card border-warn/40 bg-warn/[0.04] px-4 py-3 text-sm text-fg-muted">
          <span className="text-warn">{formatPrice(overview.pendingCents)}</span>{" "}
          {`stalled at the payment step — ${count(overview.pendingOrders)} checkout${
            overview.pendingOrders === 1 ? "" : "s"
          } started and never paid. Some are people changing their mind; a run of them means the payment page is the problem.`}
        </p>
      ) : null}

      <section className="space-y-3">
        <div>
          <h2 className="text-sm font-semibold">Best converters</h2>
          <p className="text-xs text-fg-dim">
            Beats with at least {MIN_PLAYS_FOR_RATE} plays in this window, ranked by sales per
            play. This is the list that tells you what to make more of.
          </p>
        </div>
        {topConverters.length === 0 ? (
          <EmptyState
            title="Not enough plays yet"
            description={`No beat has reached ${MIN_PLAYS_FOR_RATE} plays in this window. Widen the range, or come back once the store has some traffic.`}
          />
        ) : (
          <BeatList rows={topConverters} showConversion />
        )}
      </section>

      {neverSold.length > 0 ? (
        <section className="space-y-3">
          <div>
            <h2 className="text-sm font-semibold">Played, never sold</h2>
            <p className="text-xs text-fg-dim">
              People listened and did not buy. Worth a cheaper tier, a preview that reaches the
              hook sooner, or retiring. Refunded and disputed orders do not count as sales here.
            </p>
          </div>
          <BeatList rows={neverSold} />
        </section>
      ) : null}

      <section className="space-y-3">
        <div>
          <h2 className="text-sm font-semibold">Where the sales come from</h2>
          <p className="text-xs text-fg-dim">
            One beat converting well is luck. A tag or a tempo band converting well across several
            beats is a direction. Tag rows count a beat once per tag, so their plays do not sum to
            the total above.
          </p>
        </div>
        <div className="grid gap-4 lg:grid-cols-3">
          <GroupPanel title="By tag" rows={byTag} />
          <GroupPanel title="By tempo" rows={byTempo} note="In tempo order" />
          <GroupPanel title="By key" rows={byKey} />
        </div>
      </section>
    </div>
  );
}

function Header({ activeKey }: { activeKey: string }) {
  return (
    <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
      <div className="flex-1">
        <h1 className="text-lg font-bold tracking-[0.12em] uppercase">Analytics</h1>
        <p className="text-xs text-fg-dim">Which plays turn into sales</p>
      </div>
      <nav className="flex flex-wrap gap-1">
        {RANGES.map((option) => (
          <Link
            key={option.key}
            href={`/admin/analytics?range=${option.key}`}
            aria-current={option.key === activeKey ? "page" : undefined}
            className={cn(
              "border px-3 py-1.5 font-mono text-[0.6875rem] tracking-[0.12em] uppercase transition-all duration-200 active:translate-y-px",
              option.key === activeKey
                ? "border-accent bg-accent/15 text-accent shadow-glow"
                : "border-line bg-surface-2 text-fg-muted hover:border-accent/50 hover:text-accent-soft"
            )}
          >
            {option.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}

function BeatList({
  rows,
  showConversion = false,
}: {
  rows: BeatConversionRow[];
  showConversion?: boolean;
}) {
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-card border border-line">
      {rows.map((row) => (
        <li key={row.beatId}>
          <Link
            href={`/admin/beats/${row.beatId}`}
            className="flex flex-wrap items-center gap-x-4 gap-y-2 bg-surface px-4 py-3 transition-colors hover:bg-surface-2"
          >
            {/*
              Full width of its own on a phone, so the figures below wrap as one
              group rather than the rate ending up alone on a third line.
            */}
            <span className="min-w-0 flex-1 basis-full sm:basis-0">
              <span className="block truncate text-sm text-fg">{row.title}</span>
              <span className="block truncate text-xs text-fg-dim">{beatMeta(row)}</span>
            </span>

            <span className="ml-auto flex items-center gap-x-4">
              <span className="text-right text-xs text-fg-dim">
                {`${count(row.plays)} play${row.plays === 1 ? "" : "s"}`}
              </span>
              <span className="w-14 text-right text-xs text-fg-muted">
                {`${count(row.unitsSold)} sold`}
              </span>
              <span className="w-20 text-right text-sm text-fg-muted">
                {formatPrice(row.revenueCents)}
              </span>
              {showConversion ? (
                <span className="w-16 text-right font-mono text-sm font-bold text-accent">
                  {percent(row.conversion)}
                </span>
              ) : null}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function GroupPanel({
  title,
  rows,
  note,
}: {
  title: string;
  rows: GroupedConversionRow[];
  note?: string;
}) {
  if (rows.length === 0) return null;

  return (
    <div className="overflow-hidden rounded-card border border-line">
      <div className="flex items-baseline justify-between border-b border-line bg-surface-2 px-4 py-2">
        <p className="label-mono text-fg-dim">{title}</p>
        {note ? <p className="text-[0.625rem] text-fg-dim">{note}</p> : null}
      </div>
      <ul className="divide-y divide-line">
        {rows.map((row) => (
          <li
            key={row.label}
            className="flex items-center gap-3 bg-surface px-4 py-2.5 text-sm"
          >
            <span className="min-w-0 flex-1">
              <span className="block truncate text-fg">{row.label}</span>
              <span className="block text-xs text-fg-dim">
                {`${count(row.beats)} beat${row.beats === 1 ? "" : "s"} · ${count(row.plays)} plays`}
              </span>
            </span>
            <span className="text-right text-xs text-fg-dim">{`${count(row.unitsSold)} sold`}</span>
            <span className="w-14 text-right font-mono text-sm font-bold text-accent">
              {percent(row.conversion)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
