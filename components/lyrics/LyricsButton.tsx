"use client";

import { useLyrics } from "@/components/lyrics/LyricsProvider";
import { NoteIcon } from "@/components/icons";
import { cn } from "@/lib/utils";

type Props = {
  beatId: string;
  beatTitle: string;
  beatSlug: string;
  /**
   * `tile` matches the quick-add button on a card, `control` the transport
   * buttons in the player bar, `inline` a labelled button in page content.
   */
  variant?: "tile" | "control" | "inline";
  className?: string;
};

/**
 * Opens the lyrics pad for one beat.
 *
 * Filled in once something is written against that beat, which is the only cue
 * anywhere that a note exists — notes are per-device, so there is no list of
 * them to browse.
 */
export function LyricsButton({
  beatId,
  beatTitle,
  beatSlug,
  variant = "tile",
  className,
}: Props) {
  const { open, has } = useLyrics();
  const written = has(beatId);

  const label = written ? `Edit your lyrics for ${beatTitle}` : `Write lyrics for ${beatTitle}`;

  return (
    <button
      type="button"
      title={written ? "Your lyrics" : "Write lyrics"}
      aria-label={label}
      onClick={() => open({ beatId, title: beatTitle, slug: beatSlug })}
      className={cn(
        "transition-all duration-200",
        variant === "tile" &&
          cn(
            "flex size-8 items-center justify-center border backdrop-blur-sm active:scale-95",
            written
              ? "border-accent bg-accent/20 text-accent shadow-glow"
              : "border-line-strong bg-ink/80 text-fg-muted hover:border-accent hover:bg-accent/15 hover:text-accent"
          ),
        variant === "control" &&
          cn("p-2", written ? "text-accent" : "text-fg-muted hover:text-accent"),
        variant === "inline" &&
          cn(
            "flex h-8 items-center gap-2 border px-3 font-mono text-[0.6875rem] tracking-[0.14em] uppercase active:translate-y-px",
            written
              ? "border-accent/60 bg-accent/12 text-accent"
              : "border-line-strong bg-surface-2 text-fg-muted hover:border-accent/60 hover:text-accent-soft"
          ),
        className
      )}
    >
      <NoteIcon className={variant === "inline" ? "size-3.5" : "size-4"} />
      {variant === "inline" ? (written ? "Your lyrics" : "Lyrics") : null}
    </button>
  );
}
