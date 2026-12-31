"use client";

import { useStarred } from "@/components/starred/StarredProvider";
import { StarFilledIcon, StarIcon } from "@/components/icons";
import { cn } from "@/lib/utils";

type Props = {
  beatId: string;
  beatTitle: string;
  /** `tile` sits over the artwork on a card, `inline` is labelled page content. */
  variant?: "tile" | "inline";
  className?: string;
};

/**
 * Stars a beat, saving it to this browser's list.
 *
 * Rendered unstarred until the store has read localStorage, so it never
 * hydrates showing the wrong state.
 */
export function StarButton({ beatId, beatTitle, variant = "tile", className }: Props) {
  const { has, toggle } = useStarred();
  const starred = has(beatId);

  const Glyph = starred ? StarFilledIcon : StarIcon;

  return (
    <button
      type="button"
      aria-pressed={starred}
      title={starred ? "Starred" : "Star"}
      aria-label={starred ? `Unstar ${beatTitle}` : `Star ${beatTitle}`}
      onClick={() => toggle(beatId)}
      className={cn(
        "transition-all duration-200",
        variant === "tile" &&
          cn(
            "flex size-8 items-center justify-center border backdrop-blur-sm active:scale-95",
            starred
              ? "border-accent bg-accent/20 text-accent shadow-glow"
              : "border-line-strong bg-ink/80 text-fg-muted hover:border-accent hover:bg-accent/15 hover:text-accent"
          ),
        variant === "inline" &&
          cn(
            "flex h-8 items-center gap-2 border px-3 font-mono text-[0.6875rem] tracking-[0.14em] uppercase active:translate-y-px",
            starred
              ? "border-accent/60 bg-accent/12 text-accent"
              : "border-line-strong bg-surface-2 text-fg-muted hover:border-accent/60 hover:text-accent-soft"
          ),
        className
      )}
    >
      <Glyph className={variant === "inline" ? "size-3.5" : "size-4"} />
      {variant === "inline" ? (starred ? "Starred" : "Star") : null}
    </button>
  );
}
