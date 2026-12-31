import { BUCKETS, type BucketName } from "@/lib/storage/paths";

/**
 * Mirrors the per-bucket limits set in supabase/migrations/0002_storage.sql so
 * the browser can reject a bad file before starting a long upload.
 *
 * The Supabase free plan enforces a hard 50MB cap on every upload regardless of
 * these values; WAV and stem packs need the Pro plan.
 */
export const uploadRules = {
  [BUCKETS.covers]: {
    label: "cover art",
    maxBytes: 10 * 1024 * 1024,
    accept: ["image/jpeg", "image/png", "image/webp", "image/avif"],
    acceptAttribute: "image/jpeg,image/png,image/webp,image/avif",
  },
  [BUCKETS.previews]: {
    label: "preview audio",
    maxBytes: 50 * 1024 * 1024,
    accept: ["audio/mpeg", "audio/mp3", "audio/mp4", "audio/aac", "audio/wav", "audio/x-wav"],
    acceptAttribute: ".mp3,.m4a,.aac,.wav,audio/*",
  },
  [BUCKETS.deliverables]: {
    label: "deliverable",
    maxBytes: 2 * 1024 * 1024 * 1024,
    // Stem packs arrive as archives, and browsers report archive types
    // inconsistently, so anything is allowed here and the bucket has no MIME
    // restriction either.
    accept: [] as string[],
    acceptAttribute: ".mp3,.wav,.aiff,.aif,.zip,.rar,.7z,audio/*,application/zip",
  },
} satisfies Record<BucketName, unknown>;

export type UploadRule = {
  label: string;
  maxBytes: number;
  accept: string[];
  acceptAttribute: string;
};

export function getUploadRule(bucket: BucketName): UploadRule {
  return uploadRules[bucket] as UploadRule;
}

export function isBucketName(value: unknown): value is BucketName {
  return value === BUCKETS.covers || value === BUCKETS.previews || value === BUCKETS.deliverables;
}

/** Supabase's resumable endpoint requires exactly 6MB chunks. */
export const TUS_CHUNK_SIZE = 6 * 1024 * 1024;

export function resumableEndpoint(supabaseUrl: string) {
  return `${supabaseUrl.replace(/\/$/, "")}/storage/v1/upload/resumable`;
}

export function guessFileKind(filename: string, contentType?: string | null) {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".mp3") || contentType === "audio/mpeg") return "mp3" as const;
  if (lower.endsWith(".wav") || lower.endsWith(".aiff") || lower.endsWith(".aif")) {
    return "wav" as const;
  }
  if (/\.(zip|rar|7z)$/.test(lower)) return "stems" as const;
  return "other" as const;
}
