import { NextResponse } from "next/server";
import { z } from "zod";
import { assertAdmin } from "@/lib/auth/admin";
import { createServiceClient } from "@/lib/supabase/service";
import { BUCKETS, buildObjectPath } from "@/lib/storage/paths";

const bodySchema = z.object({
  beatId: z.string().uuid(),
  previewPath: z.string().min(1).max(400),
  filename: z.string().min(1).max(255),
});

/**
 * Copies an uploaded preview into the private deliverables bucket.
 *
 * Most beats are sold as the same file that is previewed, and asking the owner
 * to upload it twice would double the transfer. The two buckets have different
 * visibility, so the object is duplicated server-side rather than referenced:
 * deliverables must never resolve to a public URL, and a later change to the
 * preview must not silently change what past buyers can download.
 */
export async function POST(request: Request) {
  const admin = await assertAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Not authorized" }, { status: 401 });
  }

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const { beatId, previewPath, filename } = parsed.data;

  // The path is owner-supplied, so confine it to this beat's folder.
  if (!previewPath.startsWith(`${beatId}/`) || previewPath.includes("..")) {
    return NextResponse.json({ error: "That file does not belong to this beat." }, { status: 403 });
  }

  const supabase = createServiceClient();
  const destination = buildObjectPath(beatId, filename);

  const { error } = await supabase.storage
    .from(BUCKETS.previews)
    .copy(previewPath, destination, { destinationBucket: BUCKETS.deliverables });

  if (error) {
    console.error("Could not copy preview into deliverables", error);
    return NextResponse.json(
      { error: "Could not add the preview to the deliverables." },
      { status: 500 }
    );
  }

  const { data: info } = await supabase.storage
    .from(BUCKETS.deliverables)
    .list(beatId, { search: destination.split("/").pop() });

  const match = info?.[0];

  return NextResponse.json({
    path: destination,
    filename,
    sizeBytes: match?.metadata?.size ?? null,
    contentType: match?.metadata?.mimetype ?? null,
  });
}
