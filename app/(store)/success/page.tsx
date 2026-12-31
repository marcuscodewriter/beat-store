import type { Metadata } from "next";
import Link from "next/link";
import { ClearPurchased } from "@/components/cart/ClearPurchased";
import { ProcessingPoller } from "@/components/checkout/ProcessingPoller";
import { RememberBuyer } from "@/components/checkout/RememberBuyer";
import { ButtonLink } from "@/components/ui/Button";
import { CheckIcon, DownloadIcon, MailIcon } from "@/components/icons";
import { resolveSuccess } from "@/lib/orders/success";
import { formatBytes, formatPrice, maskEmail } from "@/lib/utils";
import type { PaymentProvider } from "@/lib/types";

export const metadata: Metadata = {
  title: "Thanks for your order",
  robots: { index: false, follow: false },
};

export default async function SuccessPage({
  searchParams,
}: {
  searchParams: Promise<{
    order?: string;
    provider?: string;
    session_id?: string;
    token?: string;
  }>;
}) {
  const query = await searchParams;

  if (!query.order) {
    return (
      <Shell title="Nothing to show here">
        <p className="text-sm text-fg-muted">
          This page appears after a purchase. Head back to the{" "}
          <Link href="/" className="text-accent-soft hover:underline">
            catalog
          </Link>
          .
        </p>
      </Shell>
    );
  }

  const provider =
    query.provider === "stripe" || query.provider === "paypal"
      ? (query.provider as PaymentProvider)
      : undefined;

  const result = await resolveSuccess({
    orderId: query.order,
    provider,
    sessionId: query.session_id,
    paypalToken: query.token,
  });

  if (result.status === "not-found") {
    return (
      <Shell title="Order not found">
        <p className="text-sm text-fg-muted">
          We could not find that order. If you were charged, your download link is on its way by
          email.
        </p>
        <ButtonLink href="/orders/lookup" variant="secondary" className="mt-5">
          Find my downloads
        </ButtonLink>
      </Shell>
    );
  }

  if (result.status === "processing") {
    return (
      <Shell title="Almost there">
        <p className="text-sm text-fg-muted">
          Order {result.orderNumber} is being confirmed. We will email{" "}
          <span className="text-fg">{result.email ? maskEmail(result.email) : "you"}</span> the
          moment it clears.
        </p>
        <div className="mt-5">
          <ProcessingPoller />
        </div>
      </Shell>
    );
  }

  const masked = result.email ? maskEmail(result.email) : "your inbox";

  return (
    <div className="mx-auto max-w-2xl px-4 py-16 sm:px-6">
      <ClearPurchased beatSlugs={(result.items ?? []).map((item) => item.beatSlug)} />
      {/*
       * Only the visitor the provider just confirmed a payment for gets their
       * details remembered. This page is reachable by knowing an order id, and
       * without that condition opening someone else's link would prefill their
       * address into your checkout form.
       */}
      {result.email && result.downloadToken ? (
        <RememberBuyer email={result.email} name={result.customerName} />
      ) : null}

      <div className="text-center">
        <span className="mx-auto flex size-12 items-center justify-center border border-accent/60 bg-accent/12 text-accent shadow-glow">
          <CheckIcon className="size-6" />
        </span>
        <h1 className="mt-6 font-mono text-2xl font-bold tracking-[0.06em] uppercase sm:text-3xl">
          <span className="text-gradient">You&rsquo;re in</span>
        </h1>
        <p className="mt-2 text-sm text-fg-muted">
          Order {result.orderNumber} ·{" "}
          {formatPrice(result.amountCents ?? 0, result.currency ?? "USD")}
        </p>
        <p className="mt-1 flex items-center justify-center gap-1.5 text-sm text-fg-muted">
          <MailIcon className="size-4" />
          {result.emailSent
            ? `A copy of your download link is on its way to ${masked}.`
            : `Your link will be emailed to ${masked} shortly.`}
        </p>
      </div>

      {result.downloadToken ? (
        <div className="mt-10 space-y-4">
          {result.items?.map((item) => (
            <section key={item.beatSlug + item.licenseName} className="surface-card overflow-hidden">
              <header className="border-b border-line bg-surface-2/50 px-4 py-3">
                <h2 className="font-mono text-sm tracking-[0.1em] text-fg uppercase">
                  {item.beatTitle}
                </h2>
                <p className="mt-0.5 font-mono text-[10px] tracking-[0.16em] text-accent/80 uppercase">
                  {item.licenseName}
                </p>
              </header>
              <ul className="divide-y divide-line">
                {item.files.map((file) => (
                  <li className="group flex items-center gap-3 px-4 py-3" key={file.path}>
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
                      href={`/api/download/${result.downloadToken}?file=${encodeURIComponent(
                        file.path
                      )}`}
                      className="flex shrink-0 items-center gap-1.5 border border-accent/50 bg-accent/10 px-3 py-1.5 font-mono text-[0.6875rem] tracking-[0.14em] text-accent uppercase transition-all duration-200 hover:bg-accent hover:text-ink hover:shadow-glow active:translate-y-px"
                    >
                      <DownloadIcon className="size-3.5" />
                      Download
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      ) : (
        <div className="surface-card mt-10 p-5 text-center">
          <p className="text-sm text-fg-muted">
            Your files are in your inbox. Nothing there after a few minutes?{" "}
            <Link href="/orders/lookup" className="text-accent-soft hover:underline">
              Resend the link
            </Link>
            .
          </p>
        </div>
      )}

      <div className="mt-10 text-center">
        <ButtonLink href="/" variant="secondary">
          Back to the catalog
        </ButtonLink>
      </div>
    </div>
  );
}

function Shell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-lg px-4 py-20 text-center sm:px-6">
      <h1 className="font-mono text-xl font-bold tracking-[0.08em] uppercase sm:text-2xl">
        {title}
      </h1>
      <div className="mt-4">{children}</div>
    </div>
  );
}
