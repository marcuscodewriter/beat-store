"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { CatalogBrowser } from "@/components/beats/CatalogBrowser";
import { useStarred } from "@/components/starred/StarredProvider";
import { StarIcon } from "@/components/icons";
import { Spinner } from "@/components/ui/Spinner";
import type { KeyFacet, TagFacet } from "@/lib/types";

/**
 * The starred list, browsed exactly like the catalogue.
 *
 * The same grid does the work, narrowed to the ids held in this browser, so
 * searching, tag filtering, ordering and paging all behave the way they do on
 * the storefront. Nothing can be rendered on the server here — the list is only
 * known once localStorage has been read — so the first page is fetched.
 */
export function StarredBrowser({ tags, keys }: { tags: TagFacet[]; keys: KeyFacet[] }) {
  const { ready, ids, dropMissing } = useStarred();

  /*
   * Once per visit to this page, not once per render: pruning changes `ids`,
   * which would otherwise send the effect round again to ask about the list it
   * just fixed.
   */
  const reconciled = useRef(false);

  /*
   * Stars are ids in this browser and nothing tells it when a beat goes away, so
   * a deleted or unpublished beat would sit in the list forever — counting
   * towards the header star, and leaving this page reading "Nothing left" under
   * a filled icon. Asking outright is the only way to find out, and this is the
   * one page where it matters enough to spend a request on.
   *
   * Deliberately separate from the grid's own paging call, which can only ever
   * speak for the page it fetched: a beat absent from page one of a filtered
   * search has not been deleted.
   */
  useEffect(() => {
    if (!ready || ids.length === 0 || reconciled.current) return;
    reconciled.current = true;

    const controller = new AbortController();

    void (async () => {
      try {
        const response = await fetch("/api/beats/available", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ ids }),
          signal: controller.signal,
        });

        // Nothing is dropped unless the store actually answered. Treating a
        // failed request as "none of these exist" would empty the list.
        if (!response.ok) return;

        const data: unknown = await response.json();
        const available = (data as { ids?: unknown })?.ids;
        if (!Array.isArray(available)) return;

        dropMissing(
          ids,
          available.filter((id): id is string => typeof id === "string")
        );
      } catch {
        // Offline, aborted, or malformed. The list stays as it is.
      }
    })();

    return () => controller.abort();
  }, [dropMissing, ids, ready]);

  if (!ready) {
    return (
      <div className="flex justify-center py-20">
        <Spinner className="text-accent" />
      </div>
    );
  }

  if (ids.length === 0) {
    return (
      <div className="surface-card px-6 py-16 text-center">
        <StarIcon className="mx-auto size-6 text-fg-dim" />
        <p className="mt-4 font-mono text-sm tracking-[0.16em] text-accent-soft uppercase">
          Nothing starred
        </p>
        <p className="mx-auto mt-2 max-w-xs text-sm text-fg-muted">
          Star a beat to keep it here.
        </p>
        <Link
          href="/"
          className="mt-6 inline-block border border-accent/50 bg-accent/10 px-4 py-2 font-mono text-[0.6875rem] tracking-[0.16em] text-accent uppercase transition-all duration-200 hover:bg-accent hover:text-ink hover:shadow-glow"
        >
          Browse beats
        </Link>
      </div>
    );
  }

  return (
    <CatalogBrowser
      tags={tags}
      keys={keys}
      ids={ids}
      defaultSort="given"
      extraSorts={["given"]}
      emptyLabel="Nothing left"
    />
  );
}
