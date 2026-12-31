import { sanitizeFilename } from "@/lib/utils";

export const BUCKETS = {
  covers: "covers",
  previews: "previews",
  deliverables: "deliverables",
} as const;

export type BucketName = (typeof BUCKETS)[keyof typeof BUCKETS];

/**
 * Public CDN URL for an object in a public bucket. Paths are stored relative to
 * their bucket, so the bucket is always supplied by the caller.
 */
export function publicStorageUrl(bucket: BucketName, path: string | null | undefined) {
  if (!path) return null;
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!base) return null;
  return `${base.replace(/\/$/, "")}/storage/v1/object/public/${bucket}/${path
    .split("/")
    .map(encodeURIComponent)
    .join("/")}`;
}

export function coverUrl(path: string | null | undefined) {
  return publicStorageUrl(BUCKETS.covers, path);
}

export function previewUrl(path: string | null | undefined) {
  return publicStorageUrl(BUCKETS.previews, path);
}

/**
 * Object key for a new upload. Beat-scoped folders keep the buckets navigable
 * in the Supabase dashboard, and the random prefix prevents collisions when the
 * same filename is uploaded twice.
 */
export function buildObjectPath(beatId: string, filename: string) {
  const suffix = Math.random().toString(36).slice(2, 8);
  return `${beatId}/${suffix}-${sanitizeFilename(filename) || "file"}`;
}
