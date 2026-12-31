"use client";

import { Upload, type DetailedError } from "tus-js-client";
import { getBrowserSupabase } from "@/lib/supabase/browser";
import { getUploadRule, TUS_CHUNK_SIZE } from "@/lib/uploads/config";
import type { BucketName } from "@/lib/storage/paths";
import { formatBytes } from "@/lib/utils";

export type UploadResult = {
  bucket: BucketName;
  path: string;
  filename: string;
  sizeBytes: number;
  contentType: string;
};

type UploadArgs = {
  file: File;
  bucket: BucketName;
  beatId: string;
  onProgress?: (percent: number) => void;
  /** Receives an abort handle so the caller can cancel a long transfer. */
  onStart?: (abort: () => void) => void;
};

function describeError(error: Error | DetailedError) {
  const status =
    "originalResponse" in error ? error.originalResponse?.getStatus() : undefined;

  if (status === 413) {
    return "Supabase rejected the file as too large. The free plan caps uploads at 50MB — the Pro plan is needed for WAV and stem packs.";
  }
  if (status === 401 || status === 403) {
    return "Upload was not authorized. Try signing in again.";
  }
  return error.message || "Upload failed.";
}

/**
 * Uploads straight from the browser to Supabase Storage over the tus resumable
 * protocol: Server Actions cap request bodies at 1MB, and this also gives real
 * progress reporting plus recovery from a dropped connection.
 */
export async function uploadFile({
  file,
  bucket,
  beatId,
  onProgress,
  onStart,
}: UploadArgs): Promise<UploadResult> {
  const rule = getUploadRule(bucket);
  if (file.size > rule.maxBytes) {
    throw new Error(
      `That ${rule.label} is ${formatBytes(file.size)}. The limit is ${formatBytes(rule.maxBytes)}.`
    );
  }

  const prepared = await fetch("/api/admin/uploads/prepare", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      bucket,
      beatId,
      filename: file.name,
      contentType: file.type || undefined,
      sizeBytes: file.size,
    }),
  });

  const preparedBody = (await prepared.json().catch(() => null)) as
    | { bucket: BucketName; path: string; endpoint: string; error?: string }
    | null;

  if (!prepared.ok || !preparedBody?.path) {
    throw new Error(preparedBody?.error ?? "Could not start the upload.");
  }

  const supabase = getBrowserSupabase();
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session?.access_token) {
    throw new Error("Your session expired. Sign in again to upload.");
  }

  const contentType = file.type || "application/octet-stream";

  await new Promise<void>((resolve, reject) => {
    const upload = new Upload(file, {
      endpoint: preparedBody.endpoint,
      retryDelays: [0, 1000, 3000, 5000, 10000],
      // Storage RLS restricts writes on these buckets to admins.
      headers: {
        authorization: `Bearer ${session.access_token}`,
        "x-upsert": "true",
      },
      uploadDataDuringCreation: true,
      removeFingerprintOnSuccess: true,
      metadata: {
        bucketName: preparedBody.bucket,
        objectName: preparedBody.path,
        contentType,
        cacheControl: "3600",
      },
      // Supabase requires exactly this chunk size.
      chunkSize: TUS_CHUNK_SIZE,
      onProgress(sent, total) {
        onProgress?.(total > 0 ? Math.round((sent / total) * 100) : 0);
      },
      onError(error) {
        reject(new Error(describeError(error)));
      },
      onSuccess() {
        resolve();
      },
    });

    onStart?.(() => {
      void upload.abort(true);
      reject(new Error("Upload canceled."));
    });

    // Resume an interrupted transfer of the same file where it left off.
    upload
      .findPreviousUploads()
      .then((previous) => {
        if (previous.length > 0) upload.resumeFromPreviousUpload(previous[0]);
        upload.start();
      })
      .catch(() => upload.start());
  });

  return {
    bucket: preparedBody.bucket,
    path: preparedBody.path,
    filename: file.name,
    sizeBytes: file.size,
    contentType,
  };
}

/** Reads the duration of an audio file without uploading it first. */
export function readAudioDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const audio = new Audio();
    const done = (value: number | null) => {
      URL.revokeObjectURL(url);
      resolve(value);
    };
    audio.preload = "metadata";
    audio.onloadedmetadata = () =>
      done(Number.isFinite(audio.duration) ? Math.round(audio.duration * 100) / 100 : null);
    audio.onerror = () => done(null);
    audio.src = url;
  });
}
