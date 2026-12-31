import { createServiceClient } from "@/lib/supabase/service";
import { BUCKETS } from "@/lib/storage/paths";

/**
 * How long an upload is left alone before it counts as abandoned.
 *
 * Every file goes to storage before the beat row is written, so there is always
 * a window where a perfectly good upload has nothing pointing at it. This has to
 * be comfortably longer than the slowest plausible upload-then-save.
 */
const GRACE_HOURS = 24;

/** Ceiling on deletions per run, so a sweep is always bounded and restartable. */
const DELETE_BUDGET = 500;

/** Storage lists in pages; this is the largest page the API will return. */
const LIST_LIMIT = 1000;

export type PruneResult = {
  dryRun: boolean;
  /** Objects deleted, or that would have been deleted on a dry run. */
  files: number;
  bytes: number;
  folders: number;
  /** True when the budget ran out before the sweep finished. */
  truncated: boolean;
  paths: string[];
  errors: string[];
};

/**
 * Deletes uploads that no beat claims.
 *
 * Abandoning the new-beat form leaves the audio, the artwork and the copy of the
 * preview in storage with no row referencing them. They never show up in the
 * studio and never get served, but they do count towards the storage bill.
 *
 * Objects are keyed by beat id, so a folder whose name is not a current beat id
 * is orphaned. Beat rows are read first and only folders missing from that list
 * are ever touched, so an upload for a beat that is saved moments later cannot
 * be swept up. The grace period covers the rest of that window.
 */
export async function pruneOrphanUploads({ dryRun = true }: { dryRun?: boolean } = {}): Promise<
  PruneResult
> {
  const supabase = createServiceClient();

  const { data: beats, error } = await supabase.from("beats").select("id");
  if (error) throw new Error(`Could not read beats: ${error.message}`);

  const known = new Set((beats ?? []).map((beat) => beat.id));
  const cutoff = Date.now() - GRACE_HOURS * 60 * 60 * 1000;

  const result: PruneResult = {
    dryRun,
    files: 0,
    bytes: 0,
    folders: 0,
    truncated: false,
    paths: [],
    errors: [],
  };

  let budget = DELETE_BUDGET;

  for (const bucket of [BUCKETS.previews, BUCKETS.covers, BUCKETS.deliverables]) {
    const { data: folders, error: listError } = await supabase.storage
      .from(bucket)
      .list("", { limit: LIST_LIMIT });

    if (listError) {
      result.errors.push(`${bucket}: ${listError.message}`);
      continue;
    }

    for (const folder of folders ?? []) {
      if (known.has(folder.name)) continue;

      if (budget <= 0) {
        result.truncated = true;
        break;
      }

      const { data: entries } = await supabase.storage
        .from(bucket)
        .list(folder.name, { limit: LIST_LIMIT });

      if (!entries?.length) continue;

      // One recent file keeps the whole folder: it is probably an upload in
      // progress for a beat that has not been saved yet.
      const newest = entries.reduce((latest, entry) => {
        const stamp = Date.parse(entry.created_at ?? entry.updated_at ?? "");
        return Number.isFinite(stamp) && stamp > latest ? stamp : latest;
      }, 0);
      if (newest > cutoff) continue;

      const batch = entries.slice(0, budget).map((entry) => `${folder.name}/${entry.name}`);
      const bytes = entries
        .slice(0, budget)
        .reduce((sum, entry) => sum + (entry.metadata?.size ?? 0), 0);

      if (batch.length < entries.length) result.truncated = true;

      if (!dryRun) {
        const { error: removeError } = await supabase.storage.from(bucket).remove(batch);
        if (removeError) {
          result.errors.push(`${bucket}/${folder.name}: ${removeError.message}`);
          continue;
        }
      }

      budget -= batch.length;
      result.files += batch.length;
      result.bytes += bytes;
      result.folders += 1;
      result.paths.push(...batch.map((path) => `${bucket}/${path}`));
    }
  }

  return result;
}
