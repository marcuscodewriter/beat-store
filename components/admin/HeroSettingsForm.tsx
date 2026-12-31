"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { saveHero } from "@/app/admin/actions/settings";
import { Button } from "@/components/ui/Button";
import { Field, Input, Textarea } from "@/components/ui/Field";
import { Spinner } from "@/components/ui/Spinner";
import type { HomeHero } from "@/lib/settings/queries";

export function HeroSettingsForm({ hero }: { hero: HomeHero }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const [eyebrow, setEyebrow] = useState(hero.eyebrow);
  const [title, setTitle] = useState(hero.title);
  const [subtitle, setSubtitle] = useState(hero.subtitle);

  function submit() {
    setError(null);
    setSaved(false);
    startTransition(async () => {
      const result = await saveHero({ eyebrow, title, subtitle });
      if (!result.ok) {
        setError(result.error ?? "Could not save.");
        return;
      }
      setSaved(true);
      router.refresh();
    });
  }

  return (
    <section className="surface-card space-y-4 p-5">
      <div className="flex items-center gap-3">
        <h2 className="flex-1 text-sm font-semibold">Home page hero</h2>
        {saved && !pending ? <span className="text-xs text-mint">Saved</span> : null}
      </div>

      <Field label="Eyebrow" hint="Small line above the headline.">
        <Input value={eyebrow} onChange={(event) => setEyebrow(event.target.value)} />
      </Field>

      <Field label="Headline" required>
        <Input value={title} onChange={(event) => setTitle(event.target.value)} />
      </Field>

      <Field label="Sub-headline">
        <Textarea value={subtitle} onChange={(event) => setSubtitle(event.target.value)} />
      </Field>

      {error ? <p className="text-xs text-danger">{error}</p> : null}

      <Button onClick={submit} disabled={pending}>
        {pending ? <Spinner className="size-3.5" /> : null}
        Save
      </Button>
    </section>
  );
}
