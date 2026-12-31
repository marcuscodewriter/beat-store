import { createServerSupabase } from "@/lib/supabase/server";
import { coverUrl, previewUrl } from "@/lib/storage/paths";
import { groupBy, mapBeatFile, mapLicenseType, mapTag } from "@/lib/beats/mappers";
import type { AdminBeat, BeatStatus, LicenseType, TagSummary } from "@/lib/types";

export type AdminBeatListItem = {
  id: string;
  slug: string;
  title: string;
  status: BeatStatus;
  coverUrl: string | null;
  isFeatured: boolean;
  isSoldExclusive: boolean;
  playCount: number;
  bpm: number | null;
  priceFromCents: number | null;
  licenseCount: number;
  fileCount: number;
  hasPreview: boolean;
  updatedAt: string;
  createdAt: string;
};

export async function listAdminBeats(): Promise<AdminBeatListItem[]> {
  const supabase = await createServerSupabase();

  const { data: beats, error } = await supabase
    .from("beats")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(500);

  if (error) throw new Error(`Failed to load beats: ${error.message}`);
  if (!beats?.length) return [];

  const ids = beats.map((beat) => beat.id);
  const [licenses, files] = await Promise.all([
    supabase.from("beat_licenses").select("beat_id, price_cents, is_active").in("beat_id", ids),
    supabase.from("beat_files").select("beat_id").in("beat_id", ids),
  ]);

  const licensesByBeat = groupBy(licenses.data ?? [], (row) => row.beat_id);
  const filesByBeat = groupBy(files.data ?? [], (row) => row.beat_id);

  return beats.map((beat) => {
    const active = (licensesByBeat.get(beat.id) ?? []).filter((row) => row.is_active);
    return {
      id: beat.id,
      slug: beat.slug,
      title: beat.title,
      status: beat.status,
      coverUrl: coverUrl(beat.cover_path),
      isFeatured: beat.is_featured,
      isSoldExclusive: Boolean(beat.sold_exclusive_at),
      playCount: beat.play_count,
      bpm: beat.bpm,
      priceFromCents: active.length ? Math.min(...active.map((row) => row.price_cents)) : null,
      licenseCount: active.length,
      fileCount: (filesByBeat.get(beat.id) ?? []).length,
      hasPreview: Boolean(beat.preview_path),
      updatedAt: beat.updated_at,
      createdAt: beat.created_at,
    };
  });
}

export async function getAdminBeat(id: string): Promise<AdminBeat | null> {
  const supabase = await createServerSupabase();

  const { data: beat, error } = await supabase.from("beats").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(`Failed to load beat: ${error.message}`);
  if (!beat) return null;

  const [tagJoin, fileRows, licenseRows] = await Promise.all([
    supabase.from("beat_tags").select("tag_id").eq("beat_id", beat.id),
    supabase.from("beat_files").select("*").eq("beat_id", beat.id).order("created_at"),
    supabase.from("beat_licenses").select("*").eq("beat_id", beat.id),
  ]);

  const tagIds = (tagJoin.data ?? []).map((row) => row.tag_id);
  const [tagRows, licenseFileRows] = await Promise.all([
    tagIds.length
      ? supabase.from("tags").select("*").in("id", tagIds)
      : Promise.resolve({ data: [] as never[] }),
    (licenseRows.data ?? []).length
      ? supabase
          .from("beat_license_files")
          .select("beat_license_id, beat_file_id")
          .in(
            "beat_license_id",
            (licenseRows.data ?? []).map((row) => row.id)
          )
      : Promise.resolve({ data: [] as never[] }),
  ]);

  const filesByLicense = groupBy(licenseFileRows.data ?? [], (row) => row.beat_license_id);

  return {
    id: beat.id,
    slug: beat.slug,
    title: beat.title,
    description: beat.description,
    bpm: beat.bpm,
    musicalKey: beat.musical_key,
    coverPath: beat.cover_path,
    previewPath: beat.preview_path,
    coverUrl: coverUrl(beat.cover_path),
    previewUrl: previewUrl(beat.preview_path),
    durationSeconds: beat.duration_seconds,
    status: beat.status,
    isFeatured: beat.is_featured,
    soldExclusiveAt: beat.sold_exclusive_at,
    playCount: beat.play_count,
    currency: beat.currency,
    publishedAt: beat.published_at,
    createdAt: beat.created_at,
    updatedAt: beat.updated_at,
    tags: (tagRows.data ?? []).map(mapTag).sort((a, b) => a.name.localeCompare(b.name)),
    files: (fileRows.data ?? []).map(mapBeatFile),
    licenses: (licenseRows.data ?? []).map((license) => ({
      id: license.id,
      licenseTypeId: license.license_type_id,
      priceCents: license.price_cents,
      isActive: license.is_active,
      fileIds: (filesByLicense.get(license.id) ?? []).map((row) => row.beat_file_id),
    })),
  };
}

export async function listTags(): Promise<TagSummary[]> {
  const supabase = await createServerSupabase();
  const { data } = await supabase.from("tags").select("*").order("name");
  return (data ?? []).map(mapTag);
}

export async function listLicenseTypes(includeInactive = false): Promise<LicenseType[]> {
  const supabase = await createServerSupabase();
  const query = supabase.from("license_types").select("*").order("sort_order");
  const { data } = includeInactive ? await query : await query.eq("is_active", true);
  return (data ?? []).map(mapLicenseType);
}
