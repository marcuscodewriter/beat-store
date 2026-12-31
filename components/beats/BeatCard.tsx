"use client";

import Image from "next/image";
import Link from "next/link";
import { QuickAddButton } from "@/components/cart/QuickAddButton";
import { LyricsButton } from "@/components/lyrics/LyricsButton";
import { toTrack, usePlayer, type PlayerQueueSource } from "@/components/player/PlayerProvider";
import { StarButton } from "@/components/starred/StarButton";
import { MusicIcon, PauseIcon, PlayIcon } from "@/components/icons";
import { Pill } from "@/components/ui/Pill";
import type { BeatSummary } from "@/lib/types";
import { cn, formatDuration, formatPrice } from "@/lib/utils";

export function BeatCard({
  beat,
  queue,
  source,
}: {
  beat: BeatSummary;
  queue: BeatSummary[];
  /** Lets playback continue past the beats loaded into the grid so far. */
  source?: PlayerQueueSource;
}) {
  const player = usePlayer();
  const track = toTrack(beat);
  const active = player.current?.id === beat.id;
  const playing = active && player.isPlaying;

  return (
    <article
      className={cn(
        "group surface-card card-live overflow-hidden",
        active && "border-accent/60 shadow-glow"
      )}
    >
      <div className="scanlines relative aspect-square overflow-hidden bg-surface-2">
        {beat.coverUrl ? (
          <Image
            src={beat.coverUrl}
            alt={beat.title}
            fill
            unoptimized
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 260px"
            className="object-cover brightness-[0.82] saturate-[0.85] transition-all duration-700 group-hover:scale-[1.04] group-hover:brightness-100 group-hover:saturate-100"
          />
        ) : (
          <div className="flex size-full items-center justify-center text-fg-dim transition-colors duration-300 group-hover:text-accent/50">
            <MusicIcon className="size-8" />
          </div>
        )}

        {/* Green wash that resolves on hover, so artwork reads as "powered on". */}
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 z-[2] bg-gradient-to-t from-ink via-transparent to-transparent opacity-90 transition-opacity duration-500 group-hover:opacity-60"
        />
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 z-[2] bg-accent/10 opacity-0 transition-opacity duration-500 group-hover:opacity-100"
        />

        {/* A line sweeps the artwork once the card is hovered. */}
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 z-[4] h-8 bg-gradient-to-b from-accent/25 to-transparent opacity-0 transition-opacity duration-300 group-hover:animate-scan group-hover:opacity-100"
        />

        {track ? (
          <button
            type="button"
            aria-label={playing ? `Pause ${beat.title}` : `Play ${beat.title}`}
            onClick={() =>
              player.toggle(
                track,
                queue.flatMap((entry) => {
                  const queued = toTrack(entry);
                  return queued ? [queued] : [];
                }),
                source
              )
            }
            className={cn(
              "absolute inset-0 z-[5] flex items-center justify-center transition-opacity duration-300",
              playing ? "opacity-100" : "opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
            )}
          >
            <span
              className={cn(
                "flex size-12 items-center justify-center border border-accent bg-ink/85 text-accent shadow-glow transition-transform duration-200",
                "hover:scale-110 active:scale-95"
              )}
            >
              {playing ? <PauseIcon className="size-5" /> : <PlayIcon className="ml-0.5 size-5" />}
            </span>
          </button>
        ) : null}

        {/* Above the full-card play overlay so these stay clickable. */}
        <span className="absolute top-2 left-2 z-[6] flex items-center gap-1.5">
          {beat.isSoldExclusive ? (
            <Pill tone="volt">Sold</Pill>
          ) : beat.cheapestLicenseId ? (
            <QuickAddButton
              beatSlug={beat.slug}
              beatTitle={beat.title}
              licenseId={beat.cheapestLicenseId}
            />
          ) : null}

          <LyricsButton beatId={beat.id} beatTitle={beat.title} beatSlug={beat.slug} />
        </span>

        {/* Opposite the actions, so three buttons never crowd one corner. */}
        <span className="absolute top-2 right-2 z-[6]">
          <StarButton beatId={beat.id} beatTitle={beat.title} />
        </span>

        {playing ? (
          <span className="absolute bottom-2 left-2 z-[5] flex h-3 items-end gap-[2px]">
            {[0, 1, 2].map((index) => (
              <span
                key={index}
                className="block h-full w-[2px] origin-bottom animate-bar bg-accent"
                style={{ animationDelay: `${index * 140}ms` }}
              />
            ))}
          </span>
        ) : null}

        {beat.durationSeconds ? (
          <span className="absolute right-2 bottom-2 z-[5] bg-ink/85 px-1.5 py-0.5 font-mono text-[10px] tracking-[0.1em] text-fg-muted">
            {formatDuration(beat.durationSeconds)}
          </span>
        ) : null}
      </div>

      <div className="space-y-2 p-3">
        <div className="flex items-start gap-2">
          <Link href={`/beats/${beat.slug}`} className="min-w-0 flex-1">
            <h3 className="truncate font-mono text-sm text-fg transition-all duration-200 group-hover:text-accent-soft group-hover:glow-text-soft">
              {beat.title}
            </h3>
            <p className="mt-0.5 truncate font-mono text-[10px] tracking-[0.14em] text-fg-dim uppercase">
              {[beat.bpm ? `${beat.bpm} BPM` : null, beat.musicalKey]
                .filter(Boolean)
                .join(" / ") || "\u00A0"}
            </p>
          </Link>

          <span className="shrink-0 font-mono text-sm text-accent">
            {beat.isSoldExclusive || beat.priceFromCents === null
              ? "—"
              : formatPrice(beat.priceFromCents, beat.currency)}
          </span>
        </div>

        {beat.tags.length > 0 ? (
          <div className="flex flex-wrap gap-1">
            {beat.tags.slice(0, 3).map((tag) => (
              <Link key={tag.id} href={`/tags/${tag.slug}`}>
                <Pill className="transition-colors hover:border-accent/50 hover:text-accent-soft">
                  {tag.name}
                </Pill>
              </Link>
            ))}
          </div>
        ) : null}
      </div>
    </article>
  );
}
