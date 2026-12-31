#!/usr/bin/env node
/**
 * Empties the covers, previews and deliverables buckets.
 *
 *   npm run wipe-storage              # list what would go
 *   npm run wipe-storage -- --delete
 *
 * The companion to supabase/truncate.sql: that clears the rows, this clears the
 * files they pointed at. Buckets and their policies are left in place.
 *
 * Uses the service-role key, so it must only ever be run locally. Unlike
 * `prune-uploads`, this does not care whether a file is still in use — it takes
 * everything.
 */
import { createClient } from "@supabase/supabase-js";

const BUCKETS = ["covers", "previews", "deliverables"];
const PAGE = 1000;

const shouldDelete = process.argv.slice(2).includes("--delete");

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !serviceKey) {
  console.error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set.");
  process.exit(1);
}

const supabase = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

console.log(`Project: ${url}`);
console.log(shouldDelete ? "Mode: DELETE\n" : "Mode: dry run\n");

let files = 0;
let bytes = 0;
let failed = 0;

for (const bucket of BUCKETS) {
  // Uploads are keyed <beat-id>/<file>, so one level of folders is enough.
  const { data: folders, error } = await supabase.storage
    .from(bucket)
    .list("", { limit: PAGE });

  if (error) {
    console.error(`error   ${bucket}: ${error.message}`);
    failed += 1;
    continue;
  }

  for (const folder of folders ?? []) {
    const { data: entries, error: listError } = await supabase.storage
      .from(bucket)
      .list(folder.name, { limit: PAGE });

    if (listError) {
      console.error(`error   ${bucket}/${folder.name}: ${listError.message}`);
      failed += 1;
      continue;
    }

    if (!entries?.length) continue;

    const paths = entries.map((entry) => `${folder.name}/${entry.name}`);
    const size = entries.reduce((sum, entry) => sum + (entry.metadata?.size ?? 0), 0);

    if (shouldDelete) {
      const { error: removeError } = await supabase.storage.from(bucket).remove(paths);
      if (removeError) {
        console.error(`error   ${bucket}/${folder.name}: ${removeError.message}`);
        failed += 1;
        continue;
      }
    }

    const verb = shouldDelete ? "removed" : "would remove";
    for (const path of paths) console.log(`${verb} ${bucket}/${path}`);

    files += paths.length;
    bytes += size;
  }
}

const size = bytes > 0 ? ` (${(bytes / 1024 / 1024).toFixed(1)}MB)` : "";

if (files === 0) {
  console.log("Storage is already empty.");
} else if (shouldDelete) {
  console.log(`\nRemoved ${files} file(s)${size}.`);
} else {
  console.log(`\n${files} file(s)${size} would go. Re-run with --delete.`);
}

if (failed > 0) {
  console.error(`\n${failed} bucket(s) or folder(s) failed; re-run to retry.`);
  process.exit(1);
}
