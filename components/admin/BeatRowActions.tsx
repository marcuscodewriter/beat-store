"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { setBeatStatus, toggleBeatFeatured } from "@/app/admin/actions/beats";
import type { BeatStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

export function BeatRowActions({
  id,
  status,
  isFeatured,
}: {
  id: string;
  status: BeatStatus;
  isFeatured: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function run(action: () => Promise<{ ok: boolean; error?: string }>) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (!result.ok) setError(result.error ?? "That did not work.");
      else router.refresh();
    });
  }

  const live = status === "published";

  return (
    <div className="flex items-center gap-1.5">
      {error ? <span className="max-w-48 text-xs text-danger">{error}</span> : null}

      <button
        type="button"
        disabled={pending}
        title={isFeatured ? "Remove from featured" : "Feature on the home page"}
        onClick={() => run(() => toggleBeatFeatured(id, !isFeatured))}
        className={cn(
          "border px-2.5 py-1 font-mono text-[10px] tracking-[0.12em] uppercase transition-all duration-200 active:translate-y-px disabled:opacity-50",
          isFeatured
            ? "border-warn/50 bg-warn/12 text-warn"
            : "border-line text-fg-dim hover:border-warn/40 hover:text-warn"
        )}
      >
        Featured
      </button>

      <button
        type="button"
        disabled={pending}
        onClick={() => run(() => setBeatStatus(id, live ? "draft" : "published"))}
        className={cn(
          "border px-2.5 py-1 font-mono text-[10px] tracking-[0.12em] uppercase transition-all duration-200 active:translate-y-px disabled:opacity-50",
          live
            ? "border-accent/50 bg-accent/12 text-accent"
            : "border-line text-fg-dim hover:border-accent/50 hover:text-accent-soft"
        )}
      >
        {live ? "Live" : "Publish"}
      </button>
    </div>
  );
}
