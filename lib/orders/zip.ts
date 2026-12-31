import type { ResolvedDownload } from "@/lib/orders/tokens";

export type ZipEntry = {
  /** Storage path in the private deliverables bucket. */
  storagePath: string;
  /** Path the file will have inside the archive. */
  zipPath: string;
  orderItemId: string;
  sizeBytes: number | null;
};

/** Longest name allowed inside the archive, before the extension. */
const NAME_LIMIT = 80;

/**
 * Strips anything that upsets Windows, macOS or zip tooling.
 *
 * A name over the limit is shortened through its stem, never its extension: a
 * long title that lost its `.wav` would extract as a file the buyer's machine no
 * longer knows how to open.
 */
function safeName(value: string, fallback: string): string {
  const cleaned = value
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/[\\/:*?"<>|]/g, "-")
    .replace(/\s+/g, " ")
    .replace(/^[\s.]+|[\s.]+$/g, "")
    .trim();

  if (cleaned.length <= NAME_LIMIT) return cleaned || fallback;

  const dot = cleaned.lastIndexOf(".");
  const extension = dot > 0 ? cleaned.slice(dot) : "";
  const stem = (dot > 0 ? cleaned.slice(0, dot) : cleaned)
    .slice(0, NAME_LIMIT - extension.length)
    .trim();

  return `${stem}${extension}` || fallback;
}

/**
 * Lays the order out as one folder per purchased license.
 *
 * Orders can contain the same beat under different tiers, or two beats whose
 * files happen to share a name, so folders are what stop one deliverable from
 * silently overwriting another when the buyer extracts the archive.
 */
export function buildZipEntries(data: ResolvedDownload): ZipEntry[] {
  const entries: ZipEntry[] = [];
  const usedFolders = new Set<string>();
  const usedPaths = new Set<string>();

  const multipleItems = data.items.length > 1;

  data.items.forEach((item, itemIndex) => {
    let folder = "";
    if (multipleItems) {
      const base = `${safeName(item.beatTitle, `beat-${itemIndex + 1}`)} - ${safeName(
        item.licenseName,
        "license"
      )}`;
      folder = base;
      let suffix = 2;
      while (usedFolders.has(folder.toLowerCase())) {
        folder = `${base} (${suffix})`;
        suffix += 1;
      }
      usedFolders.add(folder.toLowerCase());
    }

    item.files.forEach((file, fileIndex) => {
      const name = safeName(file.downloadName, `${file.kind}-${fileIndex + 1}`);
      const base = folder ? `${folder}/${name}` : name;

      let zipPath = base;
      let suffix = 2;
      while (usedPaths.has(zipPath.toLowerCase())) {
        const dot = base.lastIndexOf(".");
        zipPath =
          dot > 0
            ? `${base.slice(0, dot)} (${suffix})${base.slice(dot)}`
            : `${base} (${suffix})`;
        suffix += 1;
      }
      usedPaths.add(zipPath.toLowerCase());

      entries.push({
        storagePath: file.path,
        zipPath,
        orderItemId: item.id,
        sizeBytes: file.sizeBytes ?? null,
      });
    });
  });

  return entries;
}

/** Filename for the downloaded archive. */
export function zipFilename(orderNumber: string): string {
  return `${safeName(orderNumber, "order")}.zip`;
}
