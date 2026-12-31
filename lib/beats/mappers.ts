import type { Tables } from "@/lib/supabase/database.types";
import type {
  BeatFile,
  BeatFileKind,
  LicenseOffer,
  LicenseType,
  OrderFileSnapshot,
  TagSummary,
} from "@/lib/types";

export function mapTag(row: Tables<"tags">): TagSummary {
  return { id: row.id, name: row.name, slug: row.slug, kind: row.kind };
}

export function mapLicenseType(row: Tables<"license_types">): LicenseType {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    summary: row.summary,
    terms: row.terms,
    defaultPriceCents: row.default_price_cents,
    isExclusive: row.is_exclusive,
    isActive: row.is_active,
    sortOrder: row.sort_order,
  };
}

export function mapBeatFile(row: Tables<"beat_files">): BeatFile {
  return {
    id: row.id,
    beatId: row.beat_id,
    kind: row.kind,
    storagePath: row.storage_path,
    filename: row.filename,
    sizeBytes: row.size_bytes,
    contentType: row.content_type,
  };
}

export function mapLicenseOffer(
  license: Tables<"beat_licenses">,
  type: Tables<"license_types">
): LicenseOffer {
  return {
    id: license.id,
    licenseTypeId: type.id,
    slug: type.slug,
    name: type.name,
    summary: type.summary,
    terms: type.terms,
    priceCents: license.price_cents,
    isExclusive: type.is_exclusive,
    includedFormats: license.included_formats.filter(isBeatFileKind),
    sortOrder: type.sort_order,
  };
}

function isBeatFileKind(value: string): value is BeatFileKind {
  return value === "mp3" || value === "wav" || value === "stems" || value === "other";
}

/** order_items.files is jsonb; narrow it before the UI touches it. */
export function parseFileSnapshots(value: unknown): OrderFileSnapshot[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    if (!entry || typeof entry !== "object") return [];
    const record = entry as Record<string, unknown>;
    const path = record.path;
    const filename = record.filename;
    const kind = record.kind;
    if (typeof path !== "string" || typeof filename !== "string") return [];
    return [
      {
        path,
        filename,
        kind: typeof kind === "string" && isBeatFileKind(kind) ? kind : "other",
        sizeBytes: typeof record.sizeBytes === "number" ? record.sizeBytes : null,
      },
    ];
  });
}

export function groupBy<T, K extends string>(items: T[], key: (item: T) => K) {
  const map = new Map<K, T[]>();
  for (const item of items) {
    const group = map.get(key(item));
    if (group) group.push(item);
    else map.set(key(item), [item]);
  }
  return map;
}
