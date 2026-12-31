"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Spinner } from "@/components/ui/Spinner";

const MAX_ATTEMPTS = 12;
const INTERVAL_MS = 2500;

/**
 * Webhooks usually land within a second or two, but the buyer can arrive first.
 * Refresh a bounded number of times rather than leaving them on a dead page.
 */
export function ProcessingPoller() {
  const router = useRouter();
  const [attempts, setAttempts] = useState(0);

  useEffect(() => {
    if (attempts >= MAX_ATTEMPTS) return;
    const timer = setTimeout(() => {
      setAttempts((value) => value + 1);
      router.refresh();
    }, INTERVAL_MS);
    return () => clearTimeout(timer);
  }, [attempts, router]);

  if (attempts >= MAX_ATTEMPTS) {
    return (
      <p className="text-sm text-fg-muted">
        This is taking longer than usual. Your payment is safe — the download link will arrive by
        email as soon as it clears.
      </p>
    );
  }

  return (
    <p className="flex items-center justify-center gap-2 text-sm text-fg-muted">
      <Spinner className="size-3.5" />
      Confirming your payment…
    </p>
  );
}
