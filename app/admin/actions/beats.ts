"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/admin";
import { createServerSupabase } from "@/lib/supabase/server";
import { BUCKETS } from "@/lib/storage/paths";
import { slugify } from "@/lib/utils";
import type { TablesInsert } from "@/lib/supabase/database.types";

const fileSchema = z.object({
  key: z.string().min(1),
  id: z.string().uuid().optional(),
  kind: z.enum(["mp3", "wav", "stems", "other"]),
  path: z.string().min(1).max(500),
  filename: z.string().min(1).max(255),
  sizeBytes: z.number().int().nonnegative().nullable(),
  contentType: z.string().max(200).nullable(),
});

const licenseSchema = z.object({
  licenseTypeId: z.string().uuid(),
  isActive: z.boolean(),
  priceCents: z.number().int().min(0).max(10_000_000),
  fileKeys: z.array(z.string()),
});

const beatSchema = z.object({
  id: z.string().uuid(),
  title: z.string().trim().min(1, "Give the beat a title").max(120),
  slug: z
    .string()
    .trim()
    .min(1)
    .max(80)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and dashes only"),
  description: z.string().trim().max(4000).nullable(),
  bpm: z.number().int().min(20).max(400).nullable(),
  musicalKey: z.string().trim().max(24).nullable(),
  status: z.enum(["draft", "published", "archived"]),
  isFeatured: z.boolean(),
  coverPath: z.string().max(500).nullable(),
  previewPath: z.string().max(500).nullable(),
  durationSeconds: z.number().nonnegative().max(3600).nullable(),
  tags: z.array(z.string().trim().min(1).max(40)).max(20),
  files: z.array(fileSchema).max(40),
  licenses: z.array(licenseSchema).max(20),
});

export type BeatInput = z.input<typeof beatSchema>;

export type SaveBeatResult =
  | { ok: true; id: string; slug: string }
  | { ok: false; error: string };

/**
 * Every storage object for a beat lives under its id. Enforcing that here means
 * a tampered payload cannot point a beat at somebody else's objects.
 */
function pathBelongsToBeat(path: string | null, beatId: string) {
  return path === null || path.startsWith(`${beatId}/`);
}

export async function saveBeat(input: BeatInput): Promise<SaveBeatResult> {
  await requireAdmin();

  const parsed = beatSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the form and try again" };
  }
  const beat = parsed.data;

  const badPath =
    !pathBelongsToBeat(beat.coverPath, beat.id) ||
    !pathBelongsToBeat(beat.previewPath, beat.id) ||
    beat.files.some((file) => !pathBelongsToBeat(file.path, beat.id));
  if (badPath) {
    return { ok: false, error: "Upload paths did not match this beat. Re-upload the files." };
  }

  const activeLicenses = beat.licenses.filter((license) => license.isActive);

  if (beat.status === "published") {
    if (!beat.previewPath) {
      return { ok: false, error: "A published beat needs preview audio so visitors can listen." };
    }
    if (activeLicenses.length === 0) {
      return { ok: false, error: "Enable at least one license tier before publishing." };
    }
    const emptyTier = activeLicenses.find((license) => license.fileKeys.length === 0);
    if (emptyTier) {
      return {
        ok: false,
        error: "Every enabled tier needs at least one file, otherwise buyers receive nothing.",
      };
    }
  }

  const supabase = await createServerSupabase();

  const beatRow: TablesInsert<"beats"> = {
    id: beat.id,
    slug: beat.slug,
    title: beat.title,
    description: beat.description,
    bpm: beat.bpm,
    musical_key: beat.musicalKey,
    cover_path: beat.coverPath,
    preview_path: beat.previewPath,
    duration_seconds: beat.durationSeconds,
    status: beat.status,
    is_featured: beat.isFeatured,
  };

  const { error: upsertError } = await supabase.from("beats").upsert(beatRow);
  if (upsertError) {
    if (upsertError.code === "23505") {
      return { ok: false, error: `The link /beats/${beat.slug} is already taken.` };
    }
    return { ok: false, error: `Could not save the beat: ${upsertError.message}` };
  }

  const tagError = await syncTags(supabase, beat.id, beat.tags);
  if (tagError) return { ok: false, error: tagError };

  const fileResult = await syncFiles(supabase, beat.id, beat.files);
  if ("error" in fileResult) return { ok: false, error: fileResult.error };

  const licenseError = await syncLicenses(supabase, beat.id, beat.licenses, fileResult.idsByKey);
  if (licenseError) return { ok: false, error: licenseError };

  revalidatePath("/");
  revalidatePath(`/beats/${beat.slug}`);
  revalidatePath("/admin/beats");
  revalidatePath(`/admin/beats/${beat.id}`);

  return { ok: true, id: beat.id, slug: beat.slug };
}

type Supabase = Awaited<ReturnType<typeof createServerSupabase>>;

async function syncTags(supabase: Supabase, beatId: string, names: string[]) {
  const unique = [...new Map(names.map((name) => [name.toLowerCase(), name])).values()];

  let tagIds: string[] = [];
  if (unique.length > 0) {
    const slugs = unique.map(slugify).filter(Boolean);

    // ignoreDuplicates so an existing tag keeps its original casing rather than
    // being renamed by whoever typed it most recently.
    const { error } = await supabase.from("tags").upsert(
      unique.map((name) => ({ name, slug: slugify(name) })),
      { onConflict: "slug", ignoreDuplicates: true }
    );
    if (error) return `Could not save tags: ${error.message}`;

    const { data, error: readError } = await supabase.from("tags").select("id").in("slug", slugs);
    if (readError) return `Could not read tags: ${readError.message}`;
    tagIds = (data ?? []).map((row) => row.id);
  }

  const { error: clearError } = await supabase.from("beat_tags").delete().eq("beat_id", beatId);
  if (clearError) return `Could not update tags: ${clearError.message}`;

  if (tagIds.length > 0) {
    const { error } = await supabase
      .from("beat_tags")
      .insert(tagIds.map((tagId) => ({ beat_id: beatId, tag_id: tagId })));
    if (error) return `Could not link tags: ${error.message}`;
  }

  return null;
}

async function syncFiles(
  supabase: Supabase,
  beatId: string,
  files: z.output<typeof fileSchema>[]
): Promise<{ idsByKey: Map<string, string> } | { error: string }> {
  const { data: existing, error: existingError } = await supabase
    .from("beat_files")
    .select("id, storage_path")
    .eq("beat_id", beatId);
  if (existingError) return { error: `Could not read files: ${existingError.message}` };

  const keptIds = new Set(files.map((file) => file.id).filter(Boolean) as string[]);
  const removed = (existing ?? []).filter((row) => !keptIds.has(row.id));

  if (removed.length > 0) {
    const { error } = await supabase
      .from("beat_files")
      .delete()
      .in(
        "id",
        removed.map((row) => row.id)
      );
    if (error) return { error: `Could not remove files: ${error.message}` };

    // Best effort: a leftover object costs storage but breaks nothing.
    await supabase.storage.from(BUCKETS.deliverables).remove(removed.map((row) => row.storage_path));
  }

  const idsByKey = new Map<string, string>();
  for (const file of files) {
    if (file.id) {
      idsByKey.set(file.key, file.id);
      const { error } = await supabase
        .from("beat_files")
        .update({ kind: file.kind, filename: file.filename })
        .eq("id", file.id);
      if (error) return { error: `Could not update ${file.filename}: ${error.message}` };
      continue;
    }

    const { data, error } = await supabase
      .from("beat_files")
      .insert({
        beat_id: beatId,
        kind: file.kind,
        storage_path: file.path,
        filename: file.filename,
        size_bytes: file.sizeBytes,
        content_type: file.contentType,
      })
      .select("id")
      .single();
    if (error || !data) {
      return { error: `Could not save ${file.filename}: ${error?.message ?? "unknown error"}` };
    }
    idsByKey.set(file.key, data.id);
  }

  return { idsByKey };
}

async function syncLicenses(
  supabase: Supabase,
  beatId: string,
  licenses: z.output<typeof licenseSchema>[],
  fileIdsByKey: Map<string, string>
) {
  for (const license of licenses) {
    const { data, error } = await supabase
      .from("beat_licenses")
      .upsert(
        {
          beat_id: beatId,
          license_type_id: license.licenseTypeId,
          price_cents: license.priceCents,
          is_active: license.isActive,
        },
        { onConflict: "beat_id,license_type_id" }
      )
      .select("id")
      .single();

    if (error || !data) {
      return `Could not save license pricing: ${error?.message ?? "unknown error"}`;
    }

    const { error: clearError } = await supabase
      .from("beat_license_files")
      .delete()
      .eq("beat_license_id", data.id);
    if (clearError) return `Could not update tier files: ${clearError.message}`;

    const fileIds = license.fileKeys
      .map((key) => fileIdsByKey.get(key))
      .filter((id): id is string => Boolean(id));

    if (license.isActive && fileIds.length > 0) {
      const { error: linkError } = await supabase
        .from("beat_license_files")
        .insert(fileIds.map((fileId) => ({ beat_license_id: data.id, beat_file_id: fileId })));
      if (linkError) return `Could not link tier files: ${linkError.message}`;
    }
  }

  return null;
}

export async function setBeatStatus(
  id: string,
  status: "draft" | "published" | "archived"
): Promise<{ ok: boolean; error?: string }> {
  await requireAdmin();
  const supabase = await createServerSupabase();

  if (status === "published") {
    const { data: beat } = await supabase
      .from("beats")
      .select("preview_path")
      .eq("id", id)
      .maybeSingle();
    if (!beat?.preview_path) {
      return { ok: false, error: "Add preview audio before publishing." };
    }
    const { data: licenses } = await supabase
      .from("beat_licenses")
      .select("id")
      .eq("beat_id", id)
      .eq("is_active", true);
    if (!licenses?.length) {
      return { ok: false, error: "Enable a license tier before publishing." };
    }
  }

  const { error } = await supabase.from("beats").update({ status }).eq("id", id);
  if (error) return { ok: false, error: error.message };

  revalidatePath("/");
  revalidatePath("/admin/beats");
  return { ok: true };
}

export async function toggleBeatFeatured(id: string, isFeatured: boolean) {
  await requireAdmin();
  const supabase = await createServerSupabase();
  const { error } = await supabase.from("beats").update({ is_featured: isFeatured }).eq("id", id);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/");
  revalidatePath("/admin/beats");
  return { ok: true };
}

export async function deleteBeat(id: string): Promise<{ ok: boolean; error?: string }> {
  await requireAdmin();
  const supabase = await createServerSupabase();

  const { data: beat } = await supabase
    .from("beats")
    .select("slug, cover_path, preview_path")
    .eq("id", id)
    .maybeSingle();

  const { data: files } = await supabase
    .from("beat_files")
    .select("storage_path")
    .eq("beat_id", id);

  // order_items keep their own snapshot of title, price and files, so removing a
  // beat never rewrites somebody's purchase history.
  const { error } = await supabase.from("beats").delete().eq("id", id);
  if (error) return { ok: false, error: error.message };

  if (files?.length) {
    await supabase.storage.from(BUCKETS.deliverables).remove(files.map((f) => f.storage_path));
  }
  if (beat?.cover_path) {
    await supabase.storage.from(BUCKETS.covers).remove([beat.cover_path]);
  }
  if (beat?.preview_path) {
    await supabase.storage.from(BUCKETS.previews).remove([beat.preview_path]);
  }

  revalidatePath("/");
  revalidatePath("/admin/beats");
  if (beat?.slug) revalidatePath(`/beats/${beat.slug}`);
  return { ok: true };
}
