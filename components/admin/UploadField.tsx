"use client";

import { useRef, useState, type DragEvent } from "react";
import Image from "next/image";
import { uploadFile, readAudioDuration, type UploadResult } from "@/lib/uploads/client";
import { getUploadRule } from "@/lib/uploads/config";
import { coverUrl, previewUrl, type BucketName } from "@/lib/storage/paths";
import { CloseIcon, UploadIcon } from "@/components/icons";
import { Spinner } from "@/components/ui/Spinner";
import { cn, formatBytes } from "@/lib/utils";

export type UploadedRef = {
  path: string;
  filename: string;
  sizeBytes: number | null;
};

type Props = {
  bucket: BucketName;
  beatId: string;
  label: string;
  hint?: string;
  value: UploadedRef | null;
  onChange: (value: UploadedRef | null) => void;
  /** Reported for audio uploads so the beat duration can be stored. */
  onDuration?: (seconds: number | null) => void;
  required?: boolean;
};

export function UploadField({
  bucket,
  beatId,
  label,
  hint,
  value,
  onChange,
  onDuration,
  required,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [percent, setPercent] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  const rule = getUploadRule(bucket);
  const isImage = bucket === "covers";

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    setPercent(0);

    try {
      if (!isImage && onDuration) {
        onDuration(await readAudioDuration(file));
      }
      const result: UploadResult = await uploadFile({
        file,
        bucket,
        beatId,
        onProgress: setPercent,
      });
      onChange({
        path: result.path,
        filename: result.filename,
        sizeBytes: result.sizeBytes,
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Upload failed.");
    } finally {
      setPercent(null);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    void handleFile(event.dataTransfer.files?.[0]);
  }

  const uploading = percent !== null;
  const displayUrl = value
    ? isImage
      ? coverUrl(value.path)
      : previewUrl(value.path)
    : null;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium tracking-wide text-fg-muted">
          {label}
          {required ? <span className="ml-0.5 text-accent-soft">*</span> : null}
        </span>
        {value && !uploading ? (
          <button
            type="button"
            onClick={() => {
              onChange(null);
              onDuration?.(null);
            }}
            className="flex items-center gap-1 text-xs text-fg-dim transition-colors hover:text-danger"
          >
            <CloseIcon className="size-3" />
            Remove
          </button>
        ) : null}
      </div>

      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={cn(
          "relative rounded-card border border-dashed p-4 transition-colors",
          dragging ? "border-accent bg-accent/5" : "border-line bg-ink-2",
          uploading && "border-accent/60"
        )}
      >
        <input
          ref={inputRef}
          type="file"
          accept={rule.acceptAttribute}
          className="hidden"
          onChange={(event) => void handleFile(event.target.files?.[0])}
        />

        {uploading ? (
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-sm text-fg-muted">
              <Spinner className="size-3.5" />
              Uploading {percent}%
            </div>
            <div className="h-1 overflow-hidden bg-surface-3">
              <div
                className="h-full bg-accent shadow-[0_0_10px_rgb(0_255_106/0.7)] transition-[width]"
                style={{ width: `${percent}%` }}
              />
            </div>
          </div>
        ) : value ? (
          <div className="flex items-center gap-3">
            {isImage && displayUrl ? (
              <Image
                src={displayUrl}
                alt=""
                width={56}
                height={56}
                unoptimized
                className="size-14 shrink-0 border border-line object-cover"
              />
            ) : null}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm text-fg">{value.filename}</p>
              <p className="text-xs text-fg-dim">{formatBytes(value.sizeBytes)}</p>
              {!isImage && displayUrl ? (
                <audio controls preload="none" src={displayUrl} className="mt-2 h-8 w-full" />
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="shrink-0 border border-line px-2.5 py-1 font-mono text-[10px] tracking-[0.12em] text-fg-muted uppercase transition-colors duration-200 hover:border-accent/50 hover:text-accent-soft"
            >
              Replace
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="flex w-full items-center gap-3 text-left"
          >
            <span className="flex size-9 items-center justify-center border border-line bg-surface-2 text-fg-muted">
              <UploadIcon className="size-4" />
            </span>
            <span>
              <span className="block text-sm text-fg">Drop a file or browse</span>
              <span className="block text-xs text-fg-dim">
                {hint ?? `Up to ${formatBytes(rule.maxBytes)}`}
              </span>
            </span>
          </button>
        )}
      </div>

      {error ? <p className="text-xs text-danger">{error}</p> : null}
    </div>
  );
}
