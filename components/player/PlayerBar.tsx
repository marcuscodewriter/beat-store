"use client";

import Image from "next/image";
import Link from "next/link";
import { LyricsButton } from "@/components/lyrics/LyricsButton";
import { RESTART_THRESHOLD_SECONDS, usePlayer } from "@/components/player/PlayerProvider";
import {
  LoopIcon,
  MusicIcon,
  PauseIcon,
  PlayIcon,
  SkipBackIcon,
  SkipForwardIcon,
  VolumeIcon,
  VolumeMuteIcon,
} from "@/components/icons";
import { ButtonLink } from "@/components/ui/Button";
import { cn, formatDuration } from "@/lib/utils";

export function PlayerBar() {
  const player = usePlayer();
  const track = player.current;

  if (!track) return null;

  const total = player.duration || track.durationSeconds || 0;

  const ratio = total > 0 ? Math.min(1, player.progress / total) : 0;

  const stepsBack = player.hasPrevious && player.progress < RESTART_THRESHOLD_SECONDS;

  return (
    <div className="fixed inset-x-0 bottom-0 z-50 border-t-0 border-line bg-ink/95 backdrop-blur-xl md:border-t">
      {/*
        Below md the bar has no top edge at all — neither this accent line nor
        the border on the container above. The scrubber strip underneath draws
        its own full-width line, and anything sitting a few pixels above it read
        as one doubled edge rather than as an edge and a progress bar. From md up
        the scrubber moves into the row, so both come back.
      */}
      <span
        aria-hidden
        className="pointer-events-none absolute inset-x-0 -top-px hidden h-px bg-gradient-to-r from-transparent via-accent/50 to-transparent md:block"
      />

      {/*
        The scrubber for narrow screens, where the slider in the row below is
        hidden for want of room. It runs the full width of the bar as its own
        touch strip: the played portion is the only progress indicator on a
        phone, and dragging it seeks, so nobody has to open the beat page to move
        through a track. Above md the slider in the row takes over and this is
        gone, so there is never more than one progress control on screen.
      */}
      <div className="relative h-3 md:hidden">
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-line-strong"
        />
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-1/2 h-px origin-left -translate-y-1/2 bg-accent shadow-[0_0_10px_rgb(0_255_106/0.8)] transition-transform duration-200 ease-linear"
          style={{ transform: `scaleX(${ratio})` }}
        />
        <input
          type="range"
          min={0}
          max={total || 1}
          step={0.1}
          value={Math.min(player.progress, total || 1)}
          onChange={(event) => player.seek(Number(event.target.value))}
          aria-label="Seek"
          // The track is left transparent because the line behind it is the
          // progress; touch-none so a drag scrubs instead of scrolling the page.
          className="absolute inset-0 size-full touch-none appearance-none bg-transparent [&::-moz-range-track]:bg-transparent [&::-webkit-slider-runnable-track]:bg-transparent"
        />
      </div>

      {/*
        Two rows on a phone and one from sm up. Five transport controls, a title
        and the license button do not fit across 390px, and shrinking them to fit
        would leave nothing tappable, so below sm the controls drop to their own
        centred row.
      */}
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-3 gap-y-1.5 px-3 pt-1.5 pb-2 sm:flex-nowrap sm:gap-4 sm:px-6 sm:py-2.5">
        <Link href={`/beats/${track.slug}`} className="group flex min-w-0 items-center gap-3">
          {track.coverUrl ? (
            <Image
              src={track.coverUrl}
              alt=""
              width={44}
              height={44}
              unoptimized
              className="size-11 shrink-0 border border-line object-cover transition-colors duration-200 group-hover:border-accent/60"
            />
          ) : (
            <span className="flex size-11 shrink-0 items-center justify-center border border-line bg-surface-2 text-fg-dim transition-colors duration-200 group-hover:border-accent/60 group-hover:text-accent">
              <MusicIcon className="size-4" />
            </span>
          )}
          <span className="min-w-0">
            <span className="block truncate font-mono text-sm text-fg transition-colors duration-200 group-hover:text-accent-soft">
              {track.title}
            </span>
            <span className="block truncate font-mono text-[0.6875rem] tracking-[0.1em] text-fg-dim">
              {formatDuration(player.progress)} / {formatDuration(total)}
            </span>
          </span>
        </Link>

        <div className="order-last flex w-full shrink-0 items-center justify-center gap-1 sm:order-none sm:w-auto sm:justify-start">
          <button
            type="button"
            aria-label={stepsBack ? "Previous beat" : "Restart beat"}
            onClick={player.previous}
            className="p-2 text-fg-muted transition-colors duration-200 hover:text-accent"
          >
            <SkipBackIcon className="size-4" />
          </button>

          <button
            type="button"
            aria-label={player.isPlaying ? "Pause" : "Play"}
            onClick={() => player.toggle()}
            className="flex size-10 items-center justify-center border border-accent/60 bg-accent/12 text-accent transition-all duration-200 hover:scale-105 hover:bg-accent hover:text-ink hover:shadow-glow active:scale-95"
          >
            {player.isPlaying ? (
              <PauseIcon className="size-4" />
            ) : (
              <PlayIcon className="ml-0.5 size-4" />
            )}
          </button>

          <button
            type="button"
            aria-label="Next beat"
            disabled={!player.hasNext}
            onClick={player.next}
            className="p-2 text-fg-muted transition-colors duration-200 hover:text-accent disabled:opacity-25 disabled:hover:text-fg-muted"
          >
            <SkipForwardIcon className="size-4" />
          </button>

          <button
            type="button"
            aria-label="Repeat this beat"
            aria-pressed={player.loop}
            onClick={player.toggleLoop}
            className={cn(
              "p-2 transition-colors duration-200",
              player.loop ? "text-accent" : "text-fg-muted hover:text-accent"
            )}
          >
            <LoopIcon className="size-4" />
          </button>

          <LyricsButton
            variant="control"
            beatId={track.id}
            beatTitle={track.title}
            beatSlug={track.slug}
          />
        </div>

        <input
          type="range"
          min={0}
          max={total || 1}
          step={0.1}
          value={Math.min(player.progress, total || 1)}
          onChange={(event) => player.seek(Number(event.target.value))}
          aria-label="Seek"
          className="hidden h-4 flex-1 md:block"
        />

        <div className="hidden shrink-0 items-center gap-1.5 lg:flex">
          <button
            type="button"
            aria-label={player.muted ? "Unmute" : "Mute"}
            onClick={player.toggleMute}
            className="p-2 text-fg-muted transition-colors duration-200 hover:text-accent"
          >
            {player.muted ? (
              <VolumeMuteIcon className="size-4" />
            ) : (
              <VolumeIcon className="size-4" />
            )}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.02}
            value={player.muted ? 0 : player.volume}
            onChange={(event) => player.setVolume(Number(event.target.value))}
            aria-label="Volume"
            className="h-4 w-20"
          />
        </div>

        <ButtonLink
          href={`/beats/${track.slug}`}
          size="sm"
          variant="outline"
          className="ml-auto shrink-0 sm:ml-0"
        >
          License
        </ButtonLink>
      </div>
    </div>
  );
}
