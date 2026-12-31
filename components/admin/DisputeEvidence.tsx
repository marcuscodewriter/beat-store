"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";

/**
 * The record that answers a chargeback, with one button to take it away.
 *
 * Collapsed by default: on the great majority of orders nobody will ever need
 * it, and it is long. Both providers take evidence as pasted plain text, so
 * copying beats any amount of formatting here.
 */
export function DisputeEvidence({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard access can be refused. The textarea below is still selectable,
      // so the evidence is never actually out of reach.
      setOpen(true);
    }
  }

  return (
    <section className="surface-card space-y-3 p-4">
      <h2 className="text-sm font-semibold">Dispute evidence</h2>
      <p className="text-xs text-fg-dim">
        Terms accepted, delivery and download history, in the order Stripe and PayPal ask for it.
      </p>

      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={copy} className="flex-1">
          {copied ? "Copied" : "Copy for provider"}
        </Button>
        <Button variant="ghost" onClick={() => setOpen((value) => !value)}>
          {open ? "Hide" : "View"}
        </Button>
      </div>

      {open ? (
        <textarea
          readOnly
          value={text}
          rows={18}
          className="w-full resize-y border border-line bg-surface-2 p-2 font-mono text-[11px] leading-relaxed text-fg-muted"
        />
      ) : null}
    </section>
  );
}
