"use client";

import Image from "next/image";
import { Waveform } from "@/components/beats/Waveform";
import { LyricsButton } from "@/components/lyrics/LyricsButton";
import { toTrack, usePlayer } from "@/components/player/PlayerProvider";
import { StarButton } from "@/components/starred/StarButton";
import { MusicIcon, PauseIcon, PlayIcon } from "@/components/icons";
import type { BeatDetail } from "@/lib/types";
import { formatDuration } from "@/lib/utils";

export function BeatPlayerPanel({ beat }: { beat: BeatDetail }) {
  const player = usePlayer();
  const track = toTrack(beat);
  const active = player.current?.id === beat.id;
  const playing = active && player.isPlaying;

  const total = active
    ? player.duration || beat.durationSeconds || 0
    : beat.durationSeconds || 0;
  const elapsed = active ? player.progress : 0;
  const ratio = total > 0 ? Math.min(1, elapsed / total) : 0;

  return (
    <div className="surface-card overflow-hidden">
      <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center">
        <div className="scanlines relative aspect-square w-full shrink-0 overflow-hidden border border-line bg-surface-2 sm:size-40">
          {beat.coverUrl ? (
            <Image
              src={beat.coverUrl}
              alt={beat.title}
              fill
              unoptimized
              sizes="(max-width: 640px) 100vw, 160px"
              priority
              className="object-cover"
            />
          ) : (
            <div className="flex size-full items-center justify-center text-fg-dim">
              <MusicIcon className="size-10" />
            </div>
          )}
          <span
            aria-hidden
            className="pointer-events-none absolute inset-0 z-[2] bg-accent/[0.07]"
          />

          {/*
            Over the artwork rather than beside the transport, where a labelled
            button and the elapsed time do not both fit on a phone. It also puts
            the star where it is on a card, so it is the same gesture twice.
          */}
          <span className="absolute top-2 right-2 z-[3]">
            <StarButton beatId={beat.id} beatTitle={beat.title} />
          </span>
        </div>

        <div className="min-w-0 flex-1 space-y-4">
          <div className="flex items-center gap-3">
            {track ? (
              <button
                type="button"
                aria-label={playing ? "Pause preview" : "Play preview"}
                onClick={() => player.toggle(track, [track])}
                className="flex size-12 shrink-0 items-center justify-center border border-accent/60 bg-accent/12 text-accent transition-all duration-200 hover:scale-105 hover:bg-accent hover:text-ink hover:shadow-glow active:scale-95"
              >
                {playing ? (
                  <PauseIcon className="size-5" />
                ) : (
                  <PlayIcon className="ml-0.5 size-5" />
                )}
              </button>
            ) : null}

            <div className="min-w-0 flex-1">
              <p className="label-mono text-fg-dim">
                {track ? "preview" : "Preview unavailable"}
              </p>
              <p className="mt-1 font-mono text-sm text-accent/90">
                {formatDuration(elapsed)} / {formatDuration(total)}
              </p>
            </div>

            <LyricsButton
              variant="inline"
              beatId={beat.id}
              beatTitle={beat.title}
              beatSlug={beat.slug}
              className="shrink-0"
            />
          </div>

          {track ? (
            <Waveform
              url={track.previewUrl}
              seed={beat.id}
              progressRatio={ratio}
              onSeekRatio={(value) => {
                if (!active) {
                  player.play(track, [track]);
                  return;
                }
                if (total > 0) player.seek(value * total);
              }}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}
