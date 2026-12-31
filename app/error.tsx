"use client";

import { useEffect } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";

export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="flex min-h-[70vh] flex-col items-center justify-center px-6 text-center">
      <p className="label-mono text-danger">Signal lost</p>
      <h1 className="mt-4 font-mono text-2xl font-bold tracking-[0.04em] uppercase sm:text-3xl">
        That didn&apos;t load
      </h1>
      <p className="mt-3 max-w-md text-sm leading-relaxed text-fg-muted">
        Something broke on our side. Nothing you did caused it, and no payment was affected.
      </p>
      {error.digest ? (
        <p className="mt-4 font-mono text-xs text-fg-dim">Reference {error.digest}</p>
      ) : null}
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Button onClick={reset}>Try again</Button>
        <ButtonLink href="/" variant="outline">
          Back to the catalog
        </ButtonLink>
      </div>
    </main>
  );
}
