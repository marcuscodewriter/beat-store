"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { getPeaks, PEAK_BUCKETS } from "@/lib/audio/peaks";
import { cn } from "@/lib/utils";

/** Even spread used until the real peaks are decoded, or if decoding fails. */
function placeholderPeaks(seed: string) {
  let hash = 0;
  for (let index = 0; index < seed.length; index += 1) {
    hash = (hash * 31 + seed.charCodeAt(index)) % 100_000;
  }
  return Array.from({ length: PEAK_BUCKETS }, (_, index) => {
    const wobble = Math.sin((index + hash) * 0.35) * 0.25 + Math.sin(index * 0.11) * 0.15;
    return 0.45 + wobble;
  });
}

export function Waveform({
  url,
  seed,
  progressRatio,
  onSeekRatio,
  className,
}: {
  url: string;
  seed: string;
  progressRatio: number;
  onSeekRatio: (ratio: number) => void;
  className?: string;
}) {
  // Tagged with the url it belongs to, so switching tracks falls back to the
  // placeholder without a second state update inside the effect.
  const [decoded, setDecoded] = useState<{ url: string; peaks: number[] | null } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    getPeaks(url)
      .then((peaks) => {
        if (!cancelled) setDecoded({ url, peaks });
      })
      .catch(() => {
        // Cross-origin or unsupported codec: the placeholder shape still gives a
        // usable scrubber.
        if (!cancelled) setDecoded({ url, peaks: null });
      });
    return () => {
      cancelled = true;
    };
  }, [url]);

  const settled = decoded?.url === url;
  const peaks = settled ? decoded.peaks : null;
  const bars = useMemo(() => peaks ?? placeholderPeaks(seed), [peaks, seed]);

  function seekFromEvent(clientX: number) {
    const element = containerRef.current;
    if (!element) return;
    const { left, width } = element.getBoundingClientRect();
    if (width <= 0) return;
    onSeekRatio(Math.min(1, Math.max(0, (clientX - left) / width)));
  }

  return (
    <div
      ref={containerRef}
      role="slider"
      tabIndex={0}
      aria-label="Seek within the preview"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(progressRatio * 100)}
      onClick={(event) => seekFromEvent(event.clientX)}
      onKeyDown={(event) => {
        if (event.key === "ArrowRight") onSeekRatio(Math.min(1, progressRatio + 0.05));
        if (event.key === "ArrowLeft") onSeekRatio(Math.max(0, progressRatio - 0.05));
      }}
      className={cn(
        "group flex h-16 cursor-pointer items-center gap-px overflow-hidden select-none",
        !settled && "opacity-50",
        className
      )}
    >
      {bars.map((value, index) => {
        const played = index / bars.length <= progressRatio;
        // Fixed precision on purpose: browsers re-serialise inline style numbers
        // to fewer digits than JS prints, which hydration would read as a
        // server/client mismatch on every bar.
        const height = Math.max(6, value * 100).toFixed(2);
        return (
          <span
            key={index}
            style={{ height: `${height}%` }}
            className={cn(
              "min-w-0 flex-1 transition-all duration-300",
              played
                ? "bg-accent shadow-[0_0_8px_rgb(0_255_106/0.55)]"
                : "bg-line-strong group-hover:bg-accent/25"
            )}
          />
        );
      })}
    </div>
  );
}
