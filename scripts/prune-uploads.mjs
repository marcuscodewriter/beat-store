#!/usr/bin/env node
/**
 * Runs the orphaned-upload sweep by hand.
 *
 *   npm run prune-uploads              # list what would go
 *   npm run prune-uploads -- --delete
 *
 * Calls the same endpoint the database's scheduled job calls, so what you see
 * here is exactly what the nightly run does. Needs the app running: locally that
 * is `npm run dev`; pass --url to point at production instead.
 */
const args = process.argv.slice(2);
const shouldDelete = args.includes("--delete");

const urlFlag = args.find((arg) => arg.startsWith("--url="));
const base = (
  urlFlag?.slice("--url=".length) ??
  process.env.MAINTENANCE_URL ??
  "http://localhost:3000"
).replace(/\/$/, "");

const secret = process.env.MAINTENANCE_SECRET;
if (!secret) {
  console.error("MAINTENANCE_SECRET is not set. Add it to .env.local first.");
  process.exit(1);
}

const endpoint = `${base}/api/maintenance/prune-uploads${shouldDelete ? "?delete=1" : ""}`;

let response;
try {
  response = await fetch(endpoint, {
    method: "POST",
    headers: { authorization: `Bearer ${secret}` },
  });
} catch (cause) {
  console.error(`Could not reach ${base}. Is the app running?`);
  console.error(String(cause));
  process.exit(1);
}

if (!response.ok) {
  console.error(`${response.status} ${response.statusText}`);
  console.error(await response.text());
  process.exit(1);
}

const result = await response.json();

for (const path of result.paths) {
  console.log(`${result.dryRun ? "orphan " : "removed"} ${path}`);
}

for (const problem of result.errors) console.error(`error   ${problem}`);

const size = result.bytes > 0 ? ` (${(result.bytes / 1024 / 1024).toFixed(1)}MB)` : "";

if (result.files === 0) {
  console.log("No orphaned uploads.");
} else if (result.dryRun) {
  console.log(`\n${result.files} orphaned file(s)${size}. Re-run with --delete.`);
} else {
  console.log(`\nRemoved ${result.files} file(s)${size}.`);
}

if (result.truncated) {
  console.log("Hit the per-run limit; run it again to continue.");
}
