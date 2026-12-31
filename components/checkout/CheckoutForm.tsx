"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Checkbox, Field, Input } from "@/components/ui/Field";
import { Spinner } from "@/components/ui/Spinner";
import { LockIcon } from "@/components/icons";
import type { CartRequestItem } from "@/lib/cart/resolve";
import { TERMS_VERSION } from "@/lib/legal/terms";
import type { PaymentProvider } from "@/lib/types";
import { cn, formatPrice } from "@/lib/utils";

type Props = {
  items: CartRequestItem[];
  totalCents: number;
  currency: string;
  providers: Array<{ id: PaymentProvider; label: string }>;
  /** Decides where the provider sends an abandoned checkout back to. */
  origin: "cart" | "beat";
  /** Details of the last completed purchase on this device, if any. */
  defaultEmail?: string;
  defaultName?: string;
  /** Called once the order is saved and the browser is about to leave. */
  onHandOff?: () => void;
};

export function CheckoutForm({
  items,
  totalCents,
  currency,
  providers,
  origin,
  defaultEmail = "",
  defaultName = "",
  onHandOff,
}: Props) {
  const [email, setEmail] = useState(defaultEmail);
  const [name, setName] = useState(defaultName);
  const [agreed, setAgreed] = useState(false);
  const [provider, setProvider] = useState<PaymentProvider>(providers[0]?.id ?? "stripe");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setPending(true);

    try {
      const response = await fetch("/api/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          items,
          email,
          name,
          provider,
          origin,
          agreedToTerms: agreed,
          termsVersion: TERMS_VERSION,
        }),
      });

      const body = (await response.json().catch(() => null)) as
        | { url?: string; error?: string }
        | null;

      if (!response.ok || !body?.url) {
        setError(body?.error ?? "Could not start checkout. Please try again.");
        setPending(false);
        return;
      }

      onHandOff?.();
      // Hand off to the provider's hosted page; the pending order is already saved.
      window.location.href = body.url;
    } catch {
      setError("Network problem. Please try again.");
      setPending(false);
    }
  }

  if (providers.length === 0) {
    return (
      <div className="surface-card border-warn/40 bg-warn/[0.04] p-5">
        <p className="label-mono text-warn">Checkout is not live yet</p>
        <p className="mt-1 text-sm text-fg-muted">
          No payment provider is configured. Add Stripe or PayPal credentials to start selling.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <Field
        label="Email"
        htmlFor="email"
        required
        hint="Where your files are sent."
      >
        <Input
          id="email"
          name="email"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="you@example.com"
        />
      </Field>

      <Field label="Name" htmlFor="name" hint="Goes on the license.">
        <Input
          id="name"
          name="name"
          autoComplete="name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Your name"
        />
      </Field>

      {providers.length > 1 ? (
        <div className="space-y-2">
          <span className="label-mono block text-fg-dim">Pay with</span>
          <div className="grid gap-2 sm:grid-cols-2">
            {providers.map((option) => (
              <button
                key={option.id}
                type="button"
                onClick={() => setProvider(option.id)}
                className={cn(
                  "border px-3 py-2.5 text-left transition-all duration-200 active:translate-y-px",
                  provider === option.id
                    ? "border-accent bg-accent/10 text-fg shadow-glow"
                    : "border-line bg-surface-2 text-fg-muted hover:border-accent/50"
                )}
              >
                <span className="block font-mono text-sm tracking-[0.1em] uppercase">
                  {option.id}
                </span>
                <span className="mt-0.5 block text-xs text-fg-dim">{option.label}</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-fg-muted">
        <Checkbox
          className="mt-0.5"
          checked={agreed}
          onChange={(event) => setAgreed(event.target.checked)}
        />
        <span>
          I agree to the{" "}
          <Link href="/licenses" target="_blank" className="text-accent-soft underline">
            license terms
          </Link>{" "}
          and{" "}
          <Link href="/terms" target="_blank" className="text-accent-soft underline">
            terms of service
          </Link>
          , and I want my files straight away — so I lose any right to cancel once they are sent.
        </span>
      </label>

      {error ? (
        <p
          role="alert"
          className="animate-rise border border-danger/40 bg-danger/10 px-3 py-2 font-mono text-xs text-danger"
        >
          {error}
        </p>
      ) : null}

      <Button
        type="submit"
        size="lg"
        disabled={pending || items.length === 0 || !agreed}
        className="w-full"
      >
        {pending ? <Spinner className="size-4" /> : <LockIcon className="size-4" />}
        {pending ? "Taking you to payment" : `Pay ${formatPrice(totalCents, currency)}`}
      </Button>

      <p className="text-center text-xs text-fg-dim">
        Payment is handled by {provider === "stripe" ? "Stripe" : "PayPal"}. Card details never
        touch this site.
      </p>
    </form>
  );
}
