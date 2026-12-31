#!/usr/bin/env node
/**
 * Checks that this environment is actually able to take money and deliver files.
 *
 *   npm run preflight
 *
 * Everything here is a mistake that is invisible until a customer hits it: a
 * migration that was never run, a live Stripe key with a test webhook secret, a
 * site URL that would put localhost in a delivery email. Run it against
 * .env.local before going live, and against the production values before
 * announcing the store.
 *
 * Uses the service-role key, so run it locally rather than in a build step.
 */
import { createClient } from "@supabase/supabase-js";

const problems = [];
const warnings = [];
const notes = [];

function fail(message) {
  problems.push(message);
}
function warn(message) {
  warnings.push(message);
}
function ok(message) {
  notes.push(message);
}

// --- Environment ------------------------------------------------------------

const env = (name) => {
  const value = process.env[name];
  return value && value.trim() !== "" ? value.trim() : undefined;
};

const supabaseUrl = env("NEXT_PUBLIC_SUPABASE_URL");
const anonKey = env("NEXT_PUBLIC_SUPABASE_ANON_KEY");
const serviceKey = env("SUPABASE_SERVICE_ROLE_KEY");
const siteUrl = env("NEXT_PUBLIC_SITE_URL");

for (const [name, value] of [
  ["NEXT_PUBLIC_SUPABASE_URL", supabaseUrl],
  ["NEXT_PUBLIC_SUPABASE_ANON_KEY", anonKey],
  ["SUPABASE_SERVICE_ROLE_KEY", serviceKey],
]) {
  if (!value) fail(`${name} is not set.`);
}

if (!siteUrl) {
  fail("NEXT_PUBLIC_SITE_URL is not set. Emailed download links are built from it.");
} else if (/localhost|127\.0\.0\.1|ngrok/.test(siteUrl)) {
  warn(`NEXT_PUBLIC_SITE_URL is ${siteUrl} — fine for testing, wrong for a live store.`);
} else if (!siteUrl.startsWith("https://")) {
  fail(`NEXT_PUBLIC_SITE_URL is ${siteUrl}; it has to be https in production.`);
} else {
  ok(`Site URL ${siteUrl}`);
}

// --- Payments ---------------------------------------------------------------

const stripeKey = env("STRIPE_SECRET_KEY");
const stripeWebhook = env("STRIPE_WEBHOOK_SECRET");
const paypalMode = env("PAYPAL_MODE");
const paypalId = env("PAYPAL_CLIENT_ID");
const paypalSecret = env("PAYPAL_CLIENT_SECRET");
const paypalWebhook = env("PAYPAL_WEBHOOK_ID");

if (!stripeKey && !paypalId) {
  fail("Neither Stripe nor PayPal is configured, so nothing can be bought.");
}

if (stripeKey) {
  const live = stripeKey.startsWith("sk_live_");
  ok(`Stripe in ${live ? "LIVE" : "test"} mode`);
  if (!stripeWebhook) {
    fail("STRIPE_WEBHOOK_SECRET is missing; paid orders would never be fulfilled.");
  } else if (live && stripeWebhook.startsWith("whsec_") && stripeWebhook.length < 40) {
    warn("STRIPE_WEBHOOK_SECRET looks like a CLI secret. Live needs the endpoint's own secret.");
  }
}

if (paypalId || paypalSecret) {
  if (!paypalId || !paypalSecret) {
    fail("PayPal is half-configured: both PAYPAL_CLIENT_ID and PAYPAL_CLIENT_SECRET are needed.");
  } else {
    ok(`PayPal in ${paypalMode === "live" ? "LIVE" : "sandbox"} mode`);
    if (!paypalWebhook) {
      warn(
        "PAYPAL_WEBHOOK_ID is missing. Orders still capture when the buyer returns to the site, but a closed tab would be left unfulfilled."
      );
    }
  }
}

if (stripeKey?.startsWith("sk_live_") && paypalMode !== "live" && paypalId) {
  warn("Stripe is live but PayPal is in sandbox — PayPal buyers would not really be charged.");
}

// --- Email ------------------------------------------------------------------

if (!env("RESEND_API_KEY")) {
  fail("RESEND_API_KEY is missing, so nobody receives their files.");
} else if (!env("EMAIL_FROM")) {
  fail("EMAIL_FROM is missing.");
} else {
  ok(`Delivery email from ${env("EMAIL_FROM")}`);
}

// --- Legal ------------------------------------------------------------------

// The terms, licence and privacy notice read these straight into sentences. A
// governing-law clause with nothing to name is a clause that decides nothing,
// and it is the one that matters when the store has to enforce a licence.
if (!env("LEGAL_JURISDICTION")) {
  fail(
    "LEGAL_JURISDICTION is not set, so the terms name no governing law or court. Set it to e.g. \"the State of Georgia, USA\"."
  );
}

if (!env("LEGAL_ENTITY")) {
  warn(
    "LEGAL_ENTITY is not set, so the contract is with the store name rather than a legal person. Set it to your own name or your company."
  );
}

if (!env("LEGAL_CONTACT_EMAIL") && !env("EMAIL_REPLY_TO")) {
  warn(
    "Neither LEGAL_CONTACT_EMAIL nor EMAIL_REPLY_TO is set, so the copyright-complaint and data-request sections give nowhere to write."
  );
}

// --- Database ---------------------------------------------------------------

if (supabaseUrl && serviceKey) {
  const supabase = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });

  const requiredTables = [
    "beats",
    "beat_licenses",
    "license_types",
    "orders",
    "order_items",
    "download_tokens",
    "webhook_events",
    "rate_limits",
  ];

  for (const table of requiredTables) {
    // A real row request, not a head count: PostgREST answers a HEAD against a
    // table that does not exist without an error, so a count probe would report
    // a missing migration as healthy.
    const { error } = await supabase.from(table).select("*").limit(1);
    if (error) fail(`Table "${table}" is unreachable (${error.message}). Have all migrations run?`);
  }

  // Functions the money paths depend on. A missing one means a migration was
  // skipped, and the symptom would be refused downloads or blocked checkouts.
  const functionProbes = [
    ["consume_download_use", { target_token_id: "00000000-0000-0000-0000-000000000000" }],
    [
      "reserve_exclusive",
      {
        target_beat_id: "00000000-0000-0000-0000-000000000000",
        holder_order_id: "00000000-0000-0000-0000-000000000000",
        hold_minutes: 1,
      },
    ],
    [
      "claim_exclusive_sale",
      {
        target_beat_id: "00000000-0000-0000-0000-000000000000",
        holder_order_id: "00000000-0000-0000-0000-000000000000",
      },
    ],
    ["check_rate_limit", { target_key: "preflight", max_hits: 1000, window_seconds: 60 }],
  ];

  for (const [name, args] of functionProbes) {
    const { error } = await supabase.rpc(name, args);
    // The ids are deliberately absent, so "no rows" is a pass. Only a missing
    // function or a bad signature is a failure.
    if (error && /does not exist|schema cache|not find/i.test(error.message)) {
      fail(`Database function "${name}" is missing. Run supabase/migrations/0004_concurrency.sql.`);
    }
  }

  // The storefront cannot render a single beat without these.
  for (const [name, args] of [
    ["browse_beats", { page_size: 1 }],
    ["list_beat_tags", { max_tags: 1 }],
  ]) {
    const { error } = await supabase.rpc(name, args);
    if (error) {
      fail(`Database function "${name}" is unusable (${error.message}). Run 0005_catalogue.sql.`);
    }
  }

  const { data: buckets } = await supabase.storage.listBuckets();
  const names = new Set((buckets ?? []).map((bucket) => bucket.name));
  for (const bucket of ["covers", "previews", "deliverables"]) {
    if (!names.has(bucket)) fail(`Storage bucket "${bucket}" is missing. Run 0002_storage.sql.`);
  }

  const deliverables = (buckets ?? []).find((bucket) => bucket.name === "deliverables");
  if (deliverables?.public) {
    fail("The deliverables bucket is PUBLIC. Anyone could download paid files without paying.");
  }

  const { count: adminCount } = await supabase
    .from("admins")
    .select("*", { count: "exact", head: true });
  if (!adminCount) fail("No admin user exists. Run npm run create-admin.");

  const { count: tierCount } = await supabase
    .from("license_types")
    .select("*", { count: "exact", head: true });
  if (!tierCount) fail("No license tiers exist. Run 0003_seed.sql.");

  // Every order has to carry the version of the terms its buyer accepted, and
  // the column arrives with a migration. Without it checkout fails outright, so
  // this is worth catching here rather than on a buyer's first attempt.
  const { error: acceptanceError } = await supabase
    .from("orders")
    .select("terms_version, terms_accepted_at, disputed_at")
    .limit(1);
  if (acceptanceError) {
    fail(
      `Orders cannot record license acceptance (${acceptanceError.message}). Run supabase/migrations/0010_evidence.sql.`
    );
  }

  // Reporting is not worth blocking a launch over, but the overview page shows
  // zeros without it, which reads like a store nobody has visited.
  const { error: reportingError } = await supabase.rpc("report_overview", { since: null });
  if (reportingError) {
    warn(
      `Sales reporting is unavailable (${reportingError.message}). Run supabase/migrations/0014_reporting.sql, or the Overview and Analytics pages will show nothing.`
    );
  } else {
    ok("Sales reporting available");
  }

  // A tier whose wording predates the enforceable license text would be sold
  // and snapshotted onto real orders exactly as it reads.
  const { data: staleTiers } = await supabase
    .from("license_types")
    .select("name, terms")
    .eq("is_active", true);

  for (const tier of staleTiers ?? []) {
    if (!tier.terms || !/conditional on your payment/i.test(tier.terms)) {
      warn(
        `License tier "${tier.name}" has no payment-reversal clause, so a charged-back buyer keeps a license. Run 0011_license_terms.sql, or re-add the clause if you edited the wording.`
      );
    }
  }

  const { count: liveBeats } = await supabase
    .from("beats")
    .select("*", { count: "exact", head: true })
    .eq("status", "published");
  if (!liveBeats) warn("No beats are published, so the store front would be empty.");
  else ok(`${liveBeats} beat${liveBeats === 1 ? "" : "s"} published`);
}

// --- Report -----------------------------------------------------------------

for (const note of notes) console.log(`  ok      ${note}`);
for (const warning of warnings) console.log(`  warn    ${warning}`);
for (const problem of problems) console.log(`  BLOCKER ${problem}`);

console.log();
if (problems.length > 0) {
  console.log(`${problems.length} blocker${problems.length === 1 ? "" : "s"}. Not ready to go live.`);
  process.exit(1);
}
console.log(
  warnings.length > 0
    ? `No blockers, ${warnings.length} warning${warnings.length === 1 ? "" : "s"} to read.`
    : "Ready to go live."
);
