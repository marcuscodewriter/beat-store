"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { saveLicenseType } from "@/app/admin/actions/licenses";
import { Button } from "@/components/ui/Button";
import { Checkbox, Field, Input, Textarea } from "@/components/ui/Field";
import { Pill } from "@/components/ui/Pill";
import { Spinner } from "@/components/ui/Spinner";
import type { LicenseType } from "@/lib/types";

function TierCard({ tier }: { tier: LicenseType | null }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [open, setOpen] = useState(!tier);

  const [name, setName] = useState(tier?.name ?? "");
  const [summary, setSummary] = useState(tier?.summary ?? "");
  const [terms, setTerms] = useState(tier?.terms ?? "");
  const [price, setPrice] = useState(((tier?.defaultPriceCents ?? 0) / 100).toString());
  const [isExclusive, setIsExclusive] = useState(tier?.isExclusive ?? false);
  const [isActive, setIsActive] = useState(tier?.isActive ?? true);
  const [sortOrder, setSortOrder] = useState((tier?.sortOrder ?? 50).toString());

  function submit() {
    setError(null);
    setSaved(false);
    startTransition(async () => {
      const result = await saveLicenseType({
        id: tier?.id,
        name,
        summary: summary.trim() ? summary : null,
        terms: terms.trim() ? terms : null,
        defaultPriceCents: Math.round(Number(price || "0") * 100),
        isExclusive,
        isActive,
        sortOrder: Number(sortOrder || "0"),
      });

      if (!result.ok) {
        setError(result.error ?? "Could not save the tier.");
        return;
      }
      setSaved(true);
      if (!tier) {
        setName("");
        setSummary("");
        setTerms("");
        setOpen(false);
      }
      router.refresh();
    });
  }

  return (
    <div className="surface-card p-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-medium text-fg">{tier ? tier.name : "Add a tier"}</p>
            {tier?.isExclusive ? <Pill tone="warn">exclusive</Pill> : null}
            {tier && !tier.isActive ? <Pill>hidden</Pill> : null}
          </div>
          {tier?.summary ? (
            <p className="mt-0.5 truncate text-xs text-fg-dim">{tier.summary}</p>
          ) : null}
        </div>
        {saved && !pending ? <span className="text-xs text-mint">Saved</span> : null}
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          className="border border-line px-3 py-1 font-mono text-[10px] tracking-[0.12em] text-fg-muted uppercase transition-colors duration-200 hover:border-accent/50 hover:text-accent-soft"
        >
          {open ? "Close" : "Edit"}
        </button>
      </div>

      {open ? (
        <div className="mt-4 space-y-4 border-t border-line pt-4">
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_120px_100px]">
            <Field label="Name" required>
              <Input
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="WAV Lease"
              />
            </Field>
            <Field label="Default price ($)">
              <Input
                type="number"
                min="0"
                value={price}
                onChange={(event) => setPrice(event.target.value)}
              />
            </Field>
            <Field label="Order">
              <Input
                type="number"
                min="0"
                value={sortOrder}
                onChange={(event) => setSortOrder(event.target.value)}
              />
            </Field>
          </div>

          <Field label="One-line summary" hint="Shown on the tier card at checkout.">
            <Input
              value={summary}
              onChange={(event) => setSummary(event.target.value)}
              placeholder="Untagged WAV plus MP3. Higher stream limits."
            />
          </Field>

          <Field
            label="License terms"
            hint="Included in the delivery email and shown on the licensing page."
          >
            <Textarea
              value={terms}
              onChange={(event) => setTerms(event.target.value)}
              className="min-h-40 font-mono text-base sm:text-xs"
            />
          </Field>

          <div className="flex flex-wrap gap-5">
            <label className="flex cursor-pointer items-center gap-2 text-sm text-fg-muted">
              <Checkbox
                checked={isExclusive}
                onChange={(event) => setIsExclusive(event.target.checked)}
              />
              Selling this tier takes the beat off the store
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-sm text-fg-muted">
              <Checkbox
                checked={isActive}
                onChange={(event) => setIsActive(event.target.checked)}
              />
              Available
            </label>
          </div>

          {error ? <p className="text-xs text-danger">{error}</p> : null}

          <Button onClick={submit} disabled={pending}>
            {pending ? <Spinner className="size-3.5" /> : null}
            {tier ? "Save tier" : "Create tier"}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

export function LicenseTypeEditor({ tiers }: { tiers: LicenseType[] }) {
  return (
    <div className="space-y-3">
      {tiers.map((tier) => (
        <TierCard key={tier.id} tier={tier} />
      ))}
      <TierCard tier={null} />
    </div>
  );
}
