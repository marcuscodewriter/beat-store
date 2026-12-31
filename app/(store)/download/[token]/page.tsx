import type { Metadata } from "next";
import Link from "next/link";
import { resolveDownloadToken } from "@/lib/orders/tokens";
import { DownloadIcon, MailIcon } from "@/components/icons";
import { ButtonLink } from "@/components/ui/Button";
import { formatBytes, formatDate } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Your downloads",
  robots: { index: false, follow: false },
};

const failureCopy: Record<string, { title: string; body: string }> = {
  "not-found": {
    title: "This link is not valid",
    body: "Check you copied the whole link from your email. If it still fails, request a fresh one.",
  },
  expired: {
    title: "This link has expired",
    body: "Download links are time limited. Request a new one and it will be emailed straight away.",
  },
  revoked: {
    title: "This link was revoked",
    body: "This usually means the order was refunded. Get in touch if that is unexpected.",
  },
  exhausted: {
    title: "This link has been used up",
    body: "You have hit the download limit for this link. Request a new one to continue.",
  },
  unpaid: {
    title: "Payment has not cleared",
    body: "Once the payment completes your files unlock automatically and you will get an email.",
  },
};

export default async function DownloadPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const resolved = await resolveDownloadToken(token);

  if (!resolved.ok) {
    const copy = failureCopy[resolved.reason];
    return (
      <div className="mx-auto max-w-lg px-4 py-20 sm:px-6">
        <div className="surface-card p-6 text-center">
          <h1 className="font-mono text-xl font-bold tracking-[0.06em] uppercase">{copy.title}</h1>
          <p className="mt-2 text-sm text-fg-muted">{copy.body}</p>
          <ButtonLink href="/orders/lookup" className="mt-6">
            <MailIcon className="size-4" />
            Email me a new link
          </ButtonLink>
        </div>
      </div>
    );
  }

  const { order, items, expiresAt, remainingUses } = resolved.data;

  const allFiles = items.flatMap((item) => item.files);
  const totalBytes = allFiles.reduce((sum, file) => sum + (file.sizeBytes ?? 0), 0);

  return (
    <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
      <p className="label-mono text-accent/80">Order {order.orderNumber}</p>
      <h1 className="mt-3 font-mono text-2xl font-bold tracking-[0.06em] uppercase sm:text-3xl">
        Your downloads
      </h1>
      <p className="mt-2 text-sm text-fg-muted">
        Available until {formatDate(expiresAt)} · {remainingUses}{" "}
        {remainingUses === 1 ? "download" : "downloads"} left on this link.
      </p>

      {/* One click for the whole order, and it only costs one of those uses. */}
      {allFiles.length > 1 ? (
        <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 border border-accent/30 bg-accent/[0.04] p-4">
          <a
            href={`/api/download/${token}/zip`}
            className="flex items-center gap-2 border border-accent/60 bg-accent/10 px-4 py-2 font-mono text-xs tracking-[0.14em] text-accent uppercase transition-all duration-200 hover:bg-accent hover:text-ink hover:shadow-glow active:translate-y-px"
          >
            <DownloadIcon className="size-4" />
            Download all
          </a>
          <p className="font-mono text-[11px] tracking-[0.1em] text-fg-dim uppercase">
            {allFiles.length} files
            {totalBytes > 0 ? ` · ${formatBytes(totalBytes)}` : ""} · one zip · counts as one
            download
          </p>
        </div>
      ) : null}

      <div className="mt-8 space-y-4">
        {items.map((item) => (
          <section key={item.id} className="surface-card overflow-hidden">
            <header className="border-b border-line bg-surface-2/50 px-4 py-3">
              <h2 className="font-mono text-sm tracking-[0.1em] text-fg uppercase">
                {item.beatTitle}
              </h2>
              <p className="mt-0.5 font-mono text-[10px] tracking-[0.16em] text-accent/80 uppercase">
                {item.licenseName}
              </p>
            </header>

            <ul className="divide-y divide-line">
              {item.files.map((file, index) => (
                // Snapshots are denormalised JSON, so nothing guarantees the
                // paths within one item are distinct.
                <li key={`${file.path}-${index}`} className="flex items-center gap-3 px-4 py-3">
                  <span className="border border-line bg-surface-2 px-1.5 py-0.5 font-mono text-[10px] tracking-[0.1em] text-fg-dim uppercase">
                    {file.kind}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm text-fg">{file.downloadName}</span>
                    <span className="block text-xs text-fg-dim">
                      {formatBytes(file.sizeBytes)}
                    </span>
                  </span>
                  <a
                    href={`/api/download/${token}?file=${encodeURIComponent(file.path)}`}
                    className="flex shrink-0 items-center gap-1.5 border border-accent/50 bg-accent/10 px-3 py-1.5 font-mono text-[0.6875rem] tracking-[0.14em] text-accent uppercase transition-all duration-200 hover:bg-accent hover:text-ink hover:shadow-glow active:translate-y-px"
                  >
                    <DownloadIcon className="size-3.5" />
                    Download
                  </a>
                </li>
              ))}
            </ul>

            {item.licenseTerms ? (
              <details className="border-t border-line px-4 py-3">
                <summary className="cursor-pointer text-xs font-medium text-fg-muted">
                  {item.licenseName} terms
                </summary>
                <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-fg-dim">
                  {item.licenseTerms}
                </p>
              </details>
            ) : null}
          </section>
        ))}
      </div>

      <p className="mt-8 text-xs text-fg-dim">
        Keep these files backed up. If you lose them you can always{" "}
        <Link href="/orders/lookup" className="text-accent-soft hover:underline">
          request a new link
        </Link>
        .
      </p>
    </div>
  );
}
