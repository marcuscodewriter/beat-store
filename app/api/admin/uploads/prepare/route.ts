import { NextResponse } from "next/server";
import { z } from "zod";
import { assertAdmin } from "@/lib/auth/admin";
import { buildObjectPath } from "@/lib/storage/paths";
import { getUploadRule, isBucketName, resumableEndpoint } from "@/lib/uploads/config";
import { formatBytes } from "@/lib/utils";
import { requireEnv } from "@/lib/config/env";

const bodySchema = z.object({
  bucket: z.string(),
  beatId: z.string().uuid(),
  filename: z.string().min(1).max(255),
  contentType: z.string().max(200).optional(),
  sizeBytes: z.number().int().positive(),
});

/**
 * Reserves an object path for a browser-direct upload.
 *
 * Uploads cannot go through a Server Action (1MB body cap) so the browser talks
 * to Supabase Storage itself. This endpoint confirms the caller is an admin and
 * validates the file against the bucket's limits before a multi-hundred-megabyte
 * transfer starts, and it owns the naming convention for object keys.
 */
export async function POST(request: Request) {
  const admin = await assertAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Not authorized" }, { status: 401 });
  }

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid upload request" }, { status: 400 });
  }

  const { bucket, beatId, filename, contentType, sizeBytes } = parsed.data;
  if (!isBucketName(bucket)) {
    return NextResponse.json({ error: "Unknown bucket" }, { status: 400 });
  }

  const rule = getUploadRule(bucket);
  if (sizeBytes > rule.maxBytes) {
    return NextResponse.json(
      {
        error: `That ${rule.label} is ${formatBytes(sizeBytes)}. The limit is ${formatBytes(
          rule.maxBytes
        )}.`,
      },
      { status: 413 }
    );
  }

  if (rule.accept.length > 0 && contentType && !rule.accept.includes(contentType)) {
    return NextResponse.json(
      { error: `${contentType} is not an accepted ${rule.label} format.` },
      { status: 415 }
    );
  }

  return NextResponse.json({
    bucket,
    path: buildObjectPath(beatId, filename),
    endpoint: resumableEndpoint(requireEnv("NEXT_PUBLIC_SUPABASE_URL")),
  });
}
