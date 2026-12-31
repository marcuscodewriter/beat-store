"use client";

import { useRef, useState, type DragEvent } from "react";
import { uploadFile } from "@/lib/uploads/client";
import { getUploadRule, guessFileKind } from "@/lib/uploads/config";
import { BUCKETS } from "@/lib/storage/paths";
import { CloseIcon, UploadIcon } from "@/components/icons";
import { Select, type SelectOption } from "@/components/ui/Select";
import { Spinner } from "@/components/ui/Spinner";
import type { BeatFileKind } from "@/lib/types";
import { cn, formatBytes } from "@/lib/utils";

export type DeliverableDraft = {
  /** Stable client-side key; license tiers reference files by this. */
  key: string;
  /** Present for files already stored in the database. */
  id?: string;
  kind: BeatFileKind;
  path: string;
  filename: string;
  sizeBytes: number | null;
  contentType: string | null;
  /** Copied from the preview upload rather than added by hand. */
  fromPreview?: boolean;
};

const KIND_OPTIONS: Array<SelectOption<BeatFileKind>> = [
  { value: "mp3", label: "MP3" },
  { value: "wav", label: "WAV" },
  { value: "stems", label: "Stems" },
  { value: "other", label: "Other" },
];

export function DeliverablesField({
  beatId,
  files,
  onChange,
}: {
  beatId: string;
  files: DeliverableDraft[];
  onChange: (files: DeliverableDraft[]) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [queue, setQueue] = useState<Array<{ name: string; percent: number }>>([]);
  const [error, setError] = useState<string | null>(null);

  const rule = getUploadRule(BUCKETS.deliverables);

  async function handleFiles(selected: FileList | null) {
    if (!selected?.length) return;
    setError(null);

    // The `files` prop belongs to the render this loop started in, so appending
    // to it each time would keep only the last upload and silently discard the
    // rest. The running list is tracked here instead.
    let accumulated = files;

    // Sequential rather than parallel: a stem pack can be hundreds of
    // megabytes and competing uploads only slow each other down.
    for (const file of Array.from(selected)) {
      setQueue((current) => [...current, { name: file.name, percent: 0 }]);
      try {
        const result = await uploadFile({
          file,
          bucket: BUCKETS.deliverables,
          beatId,
          onProgress: (percent) =>
            setQueue((current) =>
              current.map((entry) => (entry.name === file.name ? { ...entry, percent } : entry))
            ),
        });

        accumulated = [
          ...accumulated,
          {
            key: crypto.randomUUID(),
            kind: guessFileKind(result.filename, result.contentType),
            path: result.path,
            filename: result.filename,
            sizeBytes: result.sizeBytes,
            contentType: result.contentType,
          },
        ];
        onChange(accumulated);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "Upload failed.");
      } finally {
        setQueue((current) => current.filter((entry) => entry.name !== file.name));
      }
    }

    if (inputRef.current) inputRef.current.value = "";
  }

  return (
    <div className="space-y-3">
      <div
        onDragOver={(event: DragEvent<HTMLDivElement>) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          void handleFiles(event.dataTransfer.files);
        }}
        className={cn(
          "rounded-card border border-dashed p-4 transition-colors",
          dragging ? "border-accent bg-accent/5" : "border-line bg-ink-2"
        )}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={rule.acceptAttribute}
          className="hidden"
          onChange={(event) => void handleFiles(event.target.files)}
        />
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="flex w-full items-center gap-3 text-left"
        >
          <span className="flex size-9 items-center justify-center border border-line bg-surface-2 text-fg-muted">
            <UploadIcon className="size-4" />
          </span>
          <span>
            <span className="block text-sm text-fg">Drop the files buyers receive</span>
            <span className="block text-xs text-fg-dim">
              MP3, WAV or a zipped stem pack. Never public — delivered by signed link after payment.
            </span>
          </span>
        </button>
      </div>

      {queue.length > 0 ? (
        <ul className="space-y-2">
          {queue.map((entry) => (
            <li key={entry.name} className="border border-accent/40 bg-accent/5 p-3">
              <div className="flex items-center gap-2 text-sm text-fg-muted">
                <Spinner className="size-3.5" />
                <span className="min-w-0 flex-1 truncate">{entry.name}</span>
                <span className="text-xs">{entry.percent}%</span>
              </div>
              <div className="mt-2 h-1 overflow-hidden bg-surface-3">
                <div
                  className="h-full bg-accent shadow-[0_0_10px_rgb(0_255_106/0.7)] transition-[width]"
                  style={{ width: `${entry.percent}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      ) : null}

      {files.length > 0 ? (
        <ul className="divide-y divide-line overflow-hidden rounded-card border border-line">
          {files.map((file) => (
            <li
              key={file.key}
              className="flex flex-wrap items-center gap-x-3 gap-y-2 bg-surface px-3 py-2.5"
            >
              {/* Filename takes its own row on a phone so the controls stay reachable. */}
              <div className="min-w-0 flex-1 basis-full sm:basis-auto">
                <p className="truncate text-sm text-fg">{file.filename}</p>
                <p className="text-xs text-fg-dim">
                  {formatBytes(file.sizeBytes)}
                  {file.fromPreview ? (
                    <span className="ml-2 text-accent/80">copied from your preview</span>
                  ) : null}
                </p>
              </div>
              <Select
                label={`Format for ${file.filename}`}
                value={file.kind}
                options={KIND_OPTIONS}
                onChange={(kind) =>
                  onChange(
                    files.map((entry) => (entry.key === file.key ? { ...entry, kind } : entry))
                  )
                }
                className="h-9 w-28 shrink-0 text-base sm:h-8 sm:text-xs"
              />
              <button
                type="button"
                aria-label={`Remove ${file.filename}`}
                onClick={() => onChange(files.filter((entry) => entry.key !== file.key))}
                className="ml-auto shrink-0 border border-line p-1.5 text-fg-dim transition-colors duration-200 hover:border-danger/50 hover:text-danger sm:ml-0"
              >
                <CloseIcon className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {error ? <p className="text-xs text-danger">{error}</p> : null}
    </div>
  );
}
