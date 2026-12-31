"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useCart } from "@/components/cart/CartProvider";
import { CheckoutForm } from "@/components/checkout/CheckoutForm";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Pill } from "@/components/ui/Pill";
import { Spinner } from "@/components/ui/Spinner";
import { MusicIcon, TrashIcon } from "@/components/icons";
import type { DroppedCartLine, ResolvedCart, ResolvedCartLine } from "@/lib/cart/resolve";
import type { LicenseOffer, PaymentProvider } from "@/lib/types";
import { cn, formatPrice } from "@/lib/utils";

const formatLabels: Record<string, string> = {
  mp3: "MP3",
  wav: "WAV",
  stems: "Stems",
  other: "Extras",
};

type Props = {
  providers: Array<{ id: PaymentProvider; label: string }>;
  cancelled: boolean;
  /** Details of the last completed purchase on this device, if any. */
  defaultEmail?: string;
  defaultName?: string;
};

export function CartView({ providers, cancelled, defaultEmail, defaultName }: Props) {
  const { entries, ready, add, remove, clear } = useCart();
  const [resolved, setResolved] = useState<ResolvedCart | null>(null);
  const [notices, setNotices] = useState<DroppedCartLine[]>([]);
  const [failed, setFailed] = useState(false);
  const [confirmingClear, setConfirmingClear] = useState(false);

  const isEmpty = entries.length === 0;

  // The browser only stores ids, so titles and prices are fetched on every
  // change. That also catches anything that sold or was repriced meanwhile.
  useEffect(() => {
    if (!ready || isEmpty) return;

    const controller = new AbortController();

    void (async () => {
      try {
        const response = await fetch("/api/cart", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            items: entries.map(({ beatSlug, licenseId }) => ({ beatSlug, licenseId })),
          }),
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("cart request failed");

        const data = (await response.json()) as ResolvedCart;
        setResolved(data);
        setFailed(false);

        if (data.dropped.length > 0) {
          // Held in their own state so the explanation survives the refetch that
          // clearing them out triggers.
          setNotices((current) => {
            const seen = new Set(current.map((entry) => entry.beatSlug));
            return [...current, ...data.dropped.filter((entry) => !seen.has(entry.beatSlug))];
          });
          for (const entry of data.dropped) remove(entry.beatSlug);
        }
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    })();

    return () => controller.abort();
  }, [entries, isEmpty, ready, remove]);

  /**
   * Rendered from the stored entries rather than straight from the last
   * response, so removing a beat or switching a tier lands immediately instead
   * of waiting for the round trip. Prices still only ever come from the server.
   */
  const cart = useMemo(() => {
    if (!resolved) return null;

    const bySlug = new Map(resolved.lines.map((line) => [line.beatSlug, line]));

    const lines = entries.flatMap<ResolvedCartLine>((entry) => {
      const line = bySlug.get(entry.beatSlug);
      if (!line) return [];
      const license = line.options.find((option) => option.id === entry.licenseId);
      return [license ? { ...line, license } : line];
    });

    return {
      lines,
      subtotalCents: lines.reduce((total, line) => total + line.license.priceCents, 0),
      currency: lines[0]?.currency ?? resolved.currency,
    };
  }, [entries, resolved]);

  const dropped = notices.filter((entry) => !entries.some((e) => e.beatSlug === entry.beatSlug));

  if (!ready || (!isEmpty && !cart)) {
    return (
      <div className="flex items-center gap-3 py-16 font-mono text-xs tracking-[0.16em] text-fg-dim uppercase">
        <Spinner className="size-4" />
        Loading
      </div>
    );
  }

  if (failed && !cart) {
    return (
      <div className="surface-card border-danger/40 bg-danger/[0.05] p-5">
        <p className="label-mono text-danger">Could not load your cart</p>
        <p className="mt-1 text-sm text-fg-muted">
          Your picks are still saved. Reload the page to try again.
        </p>
      </div>
    );
  }

  if (!cart || cart.lines.length === 0) {
    return (
      <div className="space-y-4">
        {dropped.length > 0 ? <DroppedNotice dropped={dropped} /> : null}
        <div className="surface-card flex flex-col items-center gap-4 px-6 py-14 text-center sm:py-16">
          <span className="flex size-12 items-center justify-center border border-line bg-surface-2 text-fg-dim">
            <MusicIcon className="size-5" />
          </span>
          <div>
            <p className="font-mono text-sm tracking-[0.16em] text-fg uppercase">
              Your cart is empty
            </p>
            <p className="mt-1.5 text-sm text-fg-muted">
              Add a few beats and license them all in one go.
            </p>
          </div>
          <Link
            href="/"
            className="font-mono text-[0.6875rem] tracking-[0.16em] text-accent uppercase transition-colors duration-200 hover:text-accent-soft"
          >
            Browse beats &rarr;
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {cancelled ? (
        <p className="border border-warn/40 bg-warn/10 px-3 py-2 text-sm text-warn">
          That payment was canceled. Nothing was charged and your cart is untouched.
        </p>
      ) : null}

      {/*
        Source order is deliberate: the beats being reviewed come before the
        payment form on a phone, and fall into the left column on a wide screen.
      */}
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-3">
          {dropped.length > 0 ? <DroppedNotice dropped={dropped} /> : null}

          {cart.lines.map((line) => (
            <article key={line.beatSlug} className="surface-card p-3 sm:p-4">
              <div className="flex gap-3">
                <Link href={`/beats/${line.beatSlug}`} className="group shrink-0">
                  {line.coverUrl ? (
                    <Image
                      src={line.coverUrl}
                      alt=""
                      width={64}
                      height={64}
                      unoptimized
                      className="size-14 border border-line object-cover transition-all duration-300 group-hover:border-accent/50 sm:size-16"
                    />
                  ) : (
                    <span className="flex size-14 items-center justify-center border border-line bg-surface-2 text-fg-dim sm:size-16">
                      <MusicIcon className="size-5" />
                    </span>
                  )}
                </Link>

                <div className="min-w-0 flex-1">
                  <div className="flex items-start gap-3">
                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/beats/${line.beatSlug}`}
                        className="block truncate font-mono text-sm text-fg transition-colors duration-200 hover:text-accent-soft"
                      >
                        {line.beatTitle}
                      </Link>
                      <p className="mt-0.5 truncate font-mono text-[10px] tracking-[0.14em] text-fg-dim uppercase">
                        {[line.bpm ? `${line.bpm} BPM` : null, line.musicalKey]
                          .filter(Boolean)
                          .join(" / ") || "\u00A0"}
                      </p>
                    </div>

                    <p className="shrink-0 font-mono text-base text-accent">
                      {formatPrice(line.license.priceCents, line.currency)}
                    </p>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    {line.license.includedFormats.map((format) => (
                      <span
                        key={format}
                        className="border border-line bg-surface-2 px-1.5 py-0.5 font-mono text-[10px] tracking-[0.1em] text-fg-muted uppercase"
                      >
                        {formatLabels[format] ?? format}
                      </span>
                    ))}
                    {line.license.isExclusive ? <Pill tone="volt">Exclusive</Pill> : null}
                  </div>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
                <TierSwitch
                  options={line.options}
                  selectedId={line.license.id}
                  currency={line.currency}
                  onSelect={(licenseId) => add(line.beatSlug, licenseId)}
                />
                <button
                  type="button"
                  onClick={() => remove(line.beatSlug)}
                  aria-label={`Remove ${line.beatTitle}`}
                  className="ml-auto inline-flex h-8 items-center gap-1.5 border border-line px-2.5 font-mono text-[10px] tracking-[0.14em] text-fg-dim uppercase transition-all duration-200 hover:border-danger/50 hover:text-danger active:translate-y-px"
                >
                  <TrashIcon className="size-3.5" />
                  Remove
                </button>
              </div>
            </article>
          ))}

          <button
            type="button"
            onClick={() => setConfirmingClear(true)}
            className="font-mono text-[10px] tracking-[0.16em] text-fg-dim uppercase transition-colors duration-200 hover:text-danger"
          >
            Empty cart
          </button>
        </div>

        <aside>
          <div className="space-y-4 lg:sticky lg:top-24">
            <div className="surface-card p-4">
              <p className="label-mono text-fg-dim">Order</p>
              <ul className="mt-3 space-y-2">
                {cart.lines.map((line) => (
                  <li key={line.beatSlug} className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 truncate text-sm text-fg-muted">
                      {line.beatTitle}
                      <span className="text-fg-dim"> · {line.license.name}</span>
                    </span>
                    <span className="shrink-0 font-mono text-xs text-fg">
                      {formatPrice(line.license.priceCents, line.currency)}
                    </span>
                  </li>
                ))}
              </ul>
              <div className="mt-3 flex items-baseline justify-between gap-3 border-t border-line pt-3">
                <span className="label-mono text-fg-dim">
                  Total · {cart.lines.length} {cart.lines.length === 1 ? "beat" : "beats"}
                </span>
                <span className="font-mono text-xl font-bold text-accent glow-text-soft">
                  {formatPrice(cart.subtotalCents, cart.currency)}
                </span>
              </div>
            </div>

            <CheckoutForm
              items={cart.lines.map((line) => ({
                beatSlug: line.beatSlug,
                licenseId: line.license.id,
              }))}
              totalCents={cart.subtotalCents}
              currency={cart.currency}
              providers={providers}
              origin="cart"
              defaultEmail={defaultEmail}
              defaultName={defaultName}
            />
          </div>
        </aside>
      </div>

      {confirmingClear ? (
        <ConfirmDialog
          title="Empty your cart?"
          body={
            cart.lines.length === 1
              ? "This removes the beat you have lined up. Nothing has been charged, and you can add it again from the catalog."
              : `This removes all ${cart.lines.length} beats you have lined up. Nothing has been charged, and you can add them again from the catalog.`
          }
          confirmLabel="Empty cart"
          onConfirm={() => {
            clear();
            setConfirmingClear(false);
          }}
          onCancel={() => setConfirmingClear(false)}
        />
      ) : null}
    </div>
  );
}

function DroppedNotice({ dropped }: { dropped: DroppedCartLine[] }) {
  return (
    <div className="surface-card border-warn/40 bg-warn/[0.05] p-4 text-left">
      <p className="label-mono text-warn">Removed from your cart</p>
      <ul className="mt-2 space-y-1">
        {dropped.map((entry) => (
          <li key={entry.beatSlug} className="text-sm text-fg-muted">
            {entry.reason}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Switching a tier here replaces the line rather than adding a second one. */
function TierSwitch({
  options,
  selectedId,
  currency,
  onSelect,
}: {
  options: LicenseOffer[];
  selectedId: string;
  currency: string;
  onSelect: (licenseId: string) => void;
}) {
  if (options.length <= 1) {
    return (
      <span className="font-mono text-[10px] tracking-[0.14em] text-fg-dim uppercase">
        {options[0]?.name ?? "License"}
      </span>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {options.map((option) => {
        const selected = option.id === selectedId;
        return (
          <button
            key={option.id}
            type="button"
            onClick={() => onSelect(option.id)}
            aria-pressed={selected}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 border px-2.5 font-mono text-[10px] tracking-[0.12em] uppercase transition-all duration-200 active:translate-y-px",
              selected
                ? "border-accent/60 bg-accent/10 text-accent"
                : "border-line text-fg-dim hover:border-accent/40 hover:text-accent-soft"
            )}
          >
            {option.name}
            <span className={selected ? "text-accent/70" : "text-fg-dim"}>
              {formatPrice(option.priceCents, currency)}
            </span>
          </button>
        );
      })}
    </div>
  );
}
