import type { Metadata } from "next";
import { downloadConfig } from "@/lib/config/env";
import { LookupForm } from "./LookupForm";

export const metadata: Metadata = {
  title: "Find my downloads",
  description: "Lost your download email? Send yourself fresh links to everything you've bought.",
  robots: { index: false },
};

function formatTtl(hours: number) {
  if (hours % 24 === 0) {
    const days = hours / 24;
    return `${days} ${days === 1 ? "day" : "days"}`;
  }
  return `${hours} ${hours === 1 ? "hour" : "hours"}`;
}

export default function OrderLookupPage() {
  return (
    <div className="mx-auto max-w-lg px-4 py-16 sm:px-6">
      <p className="label-mono text-accent">Recovery</p>
      <h1 className="mt-3 text-2xl font-bold tracking-[0.04em] uppercase sm:text-3xl">
        Find my downloads
      </h1>
      <p className="mt-3 text-sm leading-relaxed text-fg-muted">
        Enter the email you used at checkout and we&apos;ll send new download links for every order
        on that address. Links stay valid for {formatTtl(downloadConfig.ttlHours)} and allow{" "}
        {downloadConfig.maxUses} downloads.
      </p>

      <div className="mt-8">
        <LookupForm />
      </div>

      <p className="mt-6 text-xs leading-relaxed text-fg-dim">
        Bought with PayPal or a card and the order never arrived? It may still be settling. Wait a
        few minutes, then try this form. If it still doesn&apos;t show up, reply to your payment
        receipt and we&apos;ll sort it out by hand.
      </p>
    </div>
  );
}
