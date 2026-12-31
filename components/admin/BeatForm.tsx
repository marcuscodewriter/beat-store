"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { saveBeat, deleteBeat } from "@/app/admin/actions/beats";
import { DeliverablesField, type DeliverableDraft } from "@/components/admin/DeliverablesField";
import { LicenseEditor, type LicenseDraft } from "@/components/admin/LicenseEditor";
import { TagPicker } from "@/components/admin/TagPicker";
import { UploadField, type UploadedRef } from "@/components/admin/UploadField";
import { Button } from "@/components/ui/Button";
import { Checkbox, Field, Input, Textarea } from "@/components/ui/Field";
import { Select, type SelectOption } from "@/components/ui/Select";
import { Spinner } from "@/components/ui/Spinner";
import { BUCKETS } from "@/lib/storage/paths";
import { guessFileKind } from "@/lib/uploads/config";
import type { AdminBeat, BeatStatus, LicenseType, TagSummary } from "@/lib/types";
import { formatDuration, slugify, titleFromFilename } from "@/lib/utils";

type Props = {
  beatId: string;
  initial: AdminBeat | null;
  licenseTypes: LicenseType[];
  availableTags: TagSummary[];
};

/*
 * The consequence of each choice is a hint rather than part of the label, so the
 * closed control reads "Draft" instead of restating the explanation it gave
 * while it was open.
 */
const STATUS_OPTIONS: Array<SelectOption<BeatStatus>> = [
  { value: "draft", label: "Draft", hint: "Only you can see it" },
  { value: "published", label: "Published", hint: "Live on the store" },
  { value: "archived", label: "Archived", hint: "Hidden, keeps history" },
];

function initialLicenses(licenseTypes: LicenseType[], initial: AdminBeat | null): LicenseDraft[] {
  return licenseTypes.map((type) => {
    const existing = initial?.licenses.find((entry) => entry.licenseTypeId === type.id);
    const fileKeys = existing
      ? existing.fileIds.flatMap((fileId) => {
          const file = initial?.files.find((entry) => entry.id === fileId);
          return file ? [file.id] : [];
        })
      : [];

    return {
      licenseTypeId: type.id,
      isActive: existing?.isActive ?? false,
      price: ((existing?.priceCents ?? type.defaultPriceCents) / 100).toString(),
      fileKeys,
    };
  });
}

export function BeatForm({ beatId, initial, licenseTypes, availableTags }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const [title, setTitle] = useState(initial?.title ?? "");
  const [slug, setSlug] = useState(initial?.slug ?? "");
  const [slugEdited, setSlugEdited] = useState(Boolean(initial));
  const [description, setDescription] = useState(initial?.description ?? "");
  const [bpm, setBpm] = useState(initial?.bpm?.toString() ?? "");
  const [musicalKey, setMusicalKey] = useState(initial?.musicalKey ?? "");
  const [status, setStatus] = useState<BeatStatus>(initial?.status ?? "draft");
  const [isFeatured, setIsFeatured] = useState(initial?.isFeatured ?? false);
  const [durationSeconds, setDurationSeconds] = useState<number | null>(
    initial?.durationSeconds ?? null
  );
  const [tags, setTags] = useState<string[]>(initial?.tags.map((tag) => tag.name) ?? []);

  const [cover, setCover] = useState<UploadedRef | null>(
    initial?.coverPath
      ? { path: initial.coverPath, filename: "Current cover", sizeBytes: null }
      : null
  );
  const [preview, setPreview] = useState<UploadedRef | null>(
    initial?.previewPath
      ? { path: initial.previewPath, filename: "Current preview", sizeBytes: null }
      : null
  );

  // Existing files reuse their database id as the client key, so license tiers
  // can reference new and saved files the same way.
  const [files, setFiles] = useState<DeliverableDraft[]>(
    initial?.files.map((file) => ({
      key: file.id,
      id: file.id,
      kind: file.kind,
      path: file.storagePath,
      filename: file.filename,
      sizeBytes: file.sizeBytes,
      contentType: file.contentType,
    })) ?? []
  );

  const [licenses, setLicenses] = useState<LicenseDraft[]>(() =>
    initialLicenses(licenseTypes, initial)
  );

  const [adoptingPreview, setAdoptingPreview] = useState(false);
  const [previewNotice, setPreviewNotice] = useState<string | null>(null);

  const effectiveSlug = useMemo(
    () => (slugEdited ? slugify(slug) : slugify(title)),
    [slug, slugEdited, title]
  );

  const activeCount = licenses.filter((license) => license.isActive).length;

  /**
   * Keeps tier selections honest as the file list changes: keys for removed
   * files are dropped, and anything newly added joins every exclusive tier,
   * since exclusive means the buyer gets everything.
   */
  function reconcileLicenses(nextFiles: DeliverableDraft[], added: DeliverableDraft[]) {
    const valid = new Set(nextFiles.map((file) => file.key));
    setLicenses((current) =>
      current.map((license) => {
        const type = licenseTypes.find((entry) => entry.id === license.licenseTypeId);
        const kept = license.fileKeys.filter((key) => valid.has(key));
        const keys =
          type?.isExclusive && added.length > 0
            ? [...new Set([...kept, ...added.map((file) => file.key)])]
            : kept;
        return { ...license, fileKeys: keys };
      })
    );
  }

  function handleFilesChange(next: DeliverableDraft[]) {
    const added = next.filter((file) => !files.some((existing) => existing.key === file.key));
    setFiles(next);
    reconcileLicenses(next, added);
  }

  /**
   * Turns a fresh upload into a sellable beat in one step: every tier goes on
   * sale, the standard tier ships the track itself and the exclusive tier ships
   * everything. Only for new beats — on an existing one this would silently
   * overwrite deliberate pricing and file choices.
   */
  function applyStarterLicensing(previewKey: string, allFiles: DeliverableDraft[]) {
    if (initial) return;
    setLicenses((current) =>
      current.map((license) => {
        const type = licenseTypes.find((entry) => entry.id === license.licenseTypeId);
        if (!type) return license;
        return {
          ...license,
          isActive: true,
          fileKeys: type.isExclusive ? allFiles.map((file) => file.key) : [previewKey],
        };
      })
    );
  }

  async function handlePreviewChange(value: UploadedRef | null) {
    setPreview(value);
    setPreviewNotice(null);

    // Dropping an audio file first is the fastest way to add a beat, so seed
    // the title from the filename when it is still empty.
    if (value && !title.trim()) setTitle(titleFromFilename(value.filename));

    // A replaced preview should not leave the old copy in the download.
    const withoutPreview = files.filter((file) => !file.fromPreview);

    if (!value) {
      setFiles(withoutPreview);
      reconcileLicenses(withoutPreview, []);
      return;
    }

    setAdoptingPreview(true);
    try {
      const response = await fetch("/api/admin/uploads/adopt-preview", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          beatId,
          previewPath: value.path,
          filename: value.filename,
        }),
      });

      const body = (await response.json().catch(() => null)) as {
        path?: string;
        filename?: string;
        sizeBytes?: number | null;
        contentType?: string | null;
        error?: string;
      } | null;

      if (!response.ok || !body?.path) {
        throw new Error(body?.error ?? "Could not add the preview to the deliverables.");
      }

      const draft: DeliverableDraft = {
        key: crypto.randomUUID(),
        kind: guessFileKind(body.filename ?? value.filename, body.contentType ?? undefined),
        path: body.path,
        filename: body.filename ?? value.filename,
        sizeBytes: body.sizeBytes ?? value.sizeBytes,
        contentType: body.contentType ?? null,
        fromPreview: true,
      };

      const nextFiles = [draft, ...withoutPreview];
      setFiles(nextFiles);

      if (initial) {
        reconcileLicenses(nextFiles, [draft]);
      } else {
        applyStarterLicensing(draft.key, nextFiles);
      }
    } catch (cause) {
      setFiles(withoutPreview);
      reconcileLicenses(withoutPreview, []);
      setPreviewNotice(
        cause instanceof Error
          ? cause.message
          : "Could not add the preview to the deliverables. Add the file by hand below."
      );
    } finally {
      setAdoptingPreview(false);
    }
  }

  function submit(nextStatus?: BeatStatus) {
    setError(null);
    setSaved(false);

    const resolvedStatus = nextStatus ?? status;

    startTransition(async () => {
      const result = await saveBeat({
        id: beatId,
        title,
        slug: effectiveSlug,
        description: description.trim() ? description : null,
        bpm: bpm.trim() ? Number(bpm) : null,
        musicalKey: musicalKey.trim() ? musicalKey.trim() : null,
        status: resolvedStatus,
        isFeatured,
        coverPath: cover?.path ?? null,
        previewPath: preview?.path ?? null,
        durationSeconds,
        tags,
        files: files.map((file) => ({
          key: file.key,
          id: file.id,
          kind: file.kind,
          path: file.path,
          filename: file.filename,
          sizeBytes: file.sizeBytes,
          contentType: file.contentType,
        })),
        licenses: licenses.map((license) => ({
          licenseTypeId: license.licenseTypeId,
          isActive: license.isActive,
          priceCents: Math.round(Number(license.price || "0") * 100),
          fileKeys: license.fileKeys,
        })),
      });

      if (!result.ok) {
        setError(result.error);
        return;
      }

      setStatus(resolvedStatus);
      setSaved(true);
      if (!initial) {
        router.replace(`/admin/beats/${result.id}`);
      } else {
        router.refresh();
      }
    });
  }

  function remove() {
    if (!initial) return;
    const confirmed = window.confirm(
      `Delete “${initial.title}”? Uploaded files are removed too. Past orders keep their own copy of what was sold.`
    );
    if (!confirmed) return;

    startTransition(async () => {
      const result = await deleteBeat(initial.id);
      if (!result.ok) {
        setError(result.error ?? "Could not delete the beat.");
        return;
      }
      router.replace("/admin/beats");
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        {/* The title keeps its own row on a phone; sharing one truncates it to nothing. */}
        <div className="min-w-0 flex-1 basis-full sm:basis-auto">
          <h1 className="truncate text-xl font-semibold">
            {initial ? initial.title : "New beat"}
          </h1>
          <p className="text-xs text-fg-dim">
            {effectiveSlug ? `/beats/${effectiveSlug}` : "The share link appears here"}
          </p>
        </div>

        {saved && !pending ? (
          <span className="label-mono animate-rise text-accent">Saved</span>
        ) : null}

        <Button variant="secondary" onClick={() => submit()} disabled={pending}>
          {pending ? <Spinner className="size-3.5" /> : null}
          Save draft
        </Button>
        <Button onClick={() => submit("published")} disabled={pending}>
          {status === "published" ? "Save & keep live" : "Publish"}
        </Button>
      </div>

      {error ? (
        <p
          role="alert"
          className="animate-rise border border-danger/40 bg-danger/10 px-3 py-2 font-mono text-xs text-danger"
        >
          {error}
        </p>
      ) : null}

      {/*
        Ordered as the work actually happens: drop the audio, describe it, decide
        what buyers get, price it, then choose whether it is live. A single
        column keeps that order identical on a phone and on a desktop.
      */}
      <div className="max-w-3xl space-y-6">
        <div className="space-y-6">
          <section className="surface-card space-y-4 p-5">
            <h2 className="text-sm font-semibold">Artwork &amp; preview</h2>

            <UploadField
              bucket={BUCKETS.previews}
              beatId={beatId}
              label="Beat audio"
              hint="Start here. This is the file visitors stream, and by default it is what buyers download."
              value={preview}
              onChange={(value) => void handlePreviewChange(value)}
              onDuration={setDurationSeconds}
              required
            />

            {adoptingPreview ? (
              <p className="flex items-center gap-2 text-xs text-fg-muted">
                <Spinner className="size-3.5" />
                Adding it to the deliverables…
              </p>
            ) : null}

            {previewNotice ? (
              <p className="border border-warn/40 bg-warn/10 px-3 py-2 text-xs text-warn">
                {previewNotice}
              </p>
            ) : null}

            {durationSeconds ? (
              <p className="text-xs text-fg-dim">Length {formatDuration(durationSeconds)}</p>
            ) : null}

            <UploadField
              bucket={BUCKETS.covers}
              beatId={beatId}
              label="Cover art"
              hint="Optional. Square works best."
              value={cover}
              onChange={setCover}
            />
          </section>

          <section className="surface-card space-y-4 p-5">
            <h2 className="text-sm font-semibold">Details</h2>

            <Field label="Title" htmlFor="title" required>
              <Input
                id="title"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="Midnight Syrup"
              />
            </Field>

            <Field
              label="Share link"
              htmlFor="slug"
              hint="Every beat gets its own permanent URL you can post anywhere."
            >
              <div className="flex items-center gap-2">
                <span className="shrink-0 text-xs text-fg-dim">/beats/</span>
                <Input
                  id="slug"
                  value={slugEdited ? slug : effectiveSlug}
                  onChange={(event) => {
                    setSlugEdited(true);
                    setSlug(event.target.value);
                  }}
                  placeholder="midnight-syrup"
                />
              </div>
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="BPM" htmlFor="bpm">
                <Input
                  id="bpm"
                  type="number"
                  min="20"
                  max="400"
                  value={bpm}
                  onChange={(event) => setBpm(event.target.value)}
                  placeholder="142"
                />
              </Field>
              <Field label="Key" htmlFor="key">
                <Input
                  id="key"
                  value={musicalKey}
                  onChange={(event) => setMusicalKey(event.target.value)}
                  placeholder="F# minor"
                />
              </Field>
            </div>

            <Field label="Description" htmlFor="description" hint="Shown on the beat page.">
              <Textarea
                id="description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Dark, syrupy 808s with a warped vocal loop…"
              />
            </Field>

            <Field label="Tags" hint="Used by the filters on the store front.">
              <TagPicker available={availableTags} value={tags} onChange={setTags} />
            </Field>
          </section>

          <section className="surface-card space-y-4 p-5">
            <div>
              <h2 className="text-sm font-semibold">Deliverables</h2>
              <p className="mt-1 text-xs text-fg-dim">
                What the buyer downloads. Your beat audio is added here automatically — drop in a
                WAV or stem pack for anything extra. Kept in a private bucket and only ever released
                through a signed link after payment.
              </p>
            </div>
            <DeliverablesField beatId={beatId} files={files} onChange={handleFilesChange} />
          </section>

          <section className="surface-card space-y-4 p-5">
            <div>
              <h2 className="text-sm font-semibold">License tiers &amp; pricing</h2>
              <p className="mt-1 text-xs text-fg-dim">
                {activeCount === 0
                  ? "Enable at least one tier to sell this beat."
                  : `${activeCount} tier${activeCount === 1 ? "" : "s"} on sale.`}
              </p>
            </div>
            <LicenseEditor
              licenseTypes={licenseTypes}
              files={files}
              value={licenses}
              onChange={setLicenses}
            />
            <p className="text-xs text-fg-dim">
              Wording and defaults for each tier live in{" "}
              <Link href="/admin/licenses" className="text-accent-soft hover:underline">
                Licenses
              </Link>
              .
            </p>
          </section>

          <section className="surface-card space-y-4 p-5">
            <h2 className="text-sm font-semibold">Visibility</h2>

            <Field label="Status" htmlFor="status">
              {/* Named by the Field's own <label for>, which works on a button. */}
              <Select id="status" value={status} onChange={setStatus} options={STATUS_OPTIONS} />
            </Field>

            <label className="flex cursor-pointer items-center gap-2.5 text-sm text-fg-muted">
              <Checkbox
                checked={isFeatured}
                onChange={(event) => setIsFeatured(event.target.checked)}
              />
              Feature on the home page
            </label>

            {initial?.soldExclusiveAt ? (
              <p className="border border-volt/40 bg-volt/10 px-3 py-2 text-xs text-volt-soft">
                Exclusive rights sold. This beat is no longer purchasable.
              </p>
            ) : null}
          </section>

          {initial ? (
            <section className="surface-card space-y-3 p-5">
              <h2 className="text-sm font-semibold">Danger zone</h2>
              <p className="text-xs text-fg-dim">
                {initial.playCount} play{initial.playCount === 1 ? "" : "s"} recorded.
              </p>
              <Button variant="danger" onClick={remove} disabled={pending} className="w-full">
                Delete beat
              </Button>
            </section>
          ) : null}
        </div>
      </div>
    </div>
  );
}
