# Beat store

[![CI](https://github.com/marcuscodewriter/beat-store/actions/workflows/ci.yml/badge.svg)](https://github.com/marcuscodewriter/beat-store/actions/workflows/ci.yml)

A beat-selling storefront: shareable page per beat, multi-tier licensing, browser-direct uploads for large stem packs, Stripe + PayPal checkout, and automatic email delivery of the purchased files.

**Stack:** Next.js 16 (App Router, Turbopack) · TypeScript · Tailwind v4 · Supabase (Postgres + Auth + Storage) · Stripe Checkout · PayPal Orders v2 · Resend.

---

## How it fits together

```
Admin ──signed upload token──▶ Supabase Storage (covers / previews / deliverables)
Admin ──server action───────▶ Postgres (beats, tags, license tiers)

Visitor ▶ /                  catalogue + persistent player
        ▶ /beats/[slug]      the shareable link, waveform, license tiers
        ▶ /checkout/[slug]   email + name, pick a provider
                             │
              ┌──────────────┴──────────────┐
        Stripe Checkout                PayPal Orders v2
              │                              │
    /api/webhooks/stripe          /api/webhooks/paypal
              └──────────────┬──────────────┘
                       fulfillOrder()
                    mark paid · mint hashed token · send email
                             │
                 /download/[token] ─▶ 60s signed URL
```

The webhook is the only thing that marks an order paid. The success page can confirm payment with the provider to show links sooner, but it never grants access on its own.

---

## Setup

### 1. Install

```bash
npm install
cp .env.example .env.local
```

### 2. Supabase project

Create a project at [supabase.com](https://supabase.com), then from **Project settings → API** copy into `.env.local`:

| Variable | Where to find it |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `anon` public key |
| `SUPABASE_SERVICE_ROLE_KEY` | `service_role` key — server only, never expose it |

> **Upload size.** The free plan caps every upload at 50MB — fine for covers and MP3 previews, not for WAV or stem packs. The Pro plan ($25/mo) allows up to 500GB, but it is not automatic: raise the **global file size limit** under *Storage → Settings* first, because a per-bucket limit above the global one is rejected. `0002_storage.sql` asks for 2GB on the `deliverables` bucket, so set the global limit to at least that.

### 3. Run the migrations

Paste each file into the Supabase SQL editor **in order**, or apply them with the Supabase CLI:

```bash
supabase link --project-ref <your-project-ref>
supabase db push
```

| Migration | What it does |
| --- | --- |
| `0001_init.sql` | All tables, RLS policies, triggers, and the `register_beat_play` RPC |
| `0002_storage.sql` | The `covers`, `previews` and `deliverables` buckets plus their policies |
| `0003_seed.sql` | The Lease and Exclusive tiers, plus default hero copy |
| `0004_concurrency.sql` | Exclusive reservations, atomic download counting, and the shared rate-limit table |
| `0005_catalogue.sql` | Search, filtering, sorting and paging for the storefront grid |
| `0006_maintenance.sql` | The nightly job that clears out abandoned uploads |
| `0007_shuffle.sql` | Seeded random ordering, so shuffle covers the whole catalogue |
| `0008_favourites.sql` | Browsing a list of beats the caller supplies, which is how the starred view searches and pages |
| `0009_filters.sql` | Tempo and key filters, the key facet list, and ordering by fewest plays |
| `0010_evidence.sql` | Records which terms each buyer accepted, and gives a disputed order its own status |
| `0011_license_terms.sql` | Rewrites the two default license tiers to be enforceable |
| `0012_us_spelling.sql` | Corrects the tier copy in a database that already ran `0003` and `0011` |
| `0013_royalty_share.sql` | Moves the producer's writer share from 50% to 33% on both tiers |
| `0014_reporting.sql` | Joins plays to sales in Postgres, for `/admin/analytics` and the overview counts |

`0004` and `0005` are not optional, and both fail closed:

- Without `0004`, downloads, exclusive checkout and the recovery form stop working.
- Without `0005`, the storefront grid cannot load a single beat. **Run it before
  or with the deploy that introduces it**, or the shop front goes blank until you
  do.

`0006` is safe to skip; without it the housekeeping is simply manual. See
[Housekeeping](#housekeeping) for the two secrets it needs.

`0007`, `0008` and `0009` each add to the same function, and each fails narrowly
on purpose: an argument is only sent to the database when the visitor is actually
using it — the seed while shuffling, the beat list on the starred page, a tempo
or key when one is filled in — so until you run them the catalogue browses,
searches and pages exactly as before and only the new control reports an error.
The key dropdown does not even appear until `0009` is in, since it is built from
the keys the database reports. Each recreates the whole function and drops the
older versions itself, so running the latest is enough whether or not the ones
before it ever landed. Supabase reloads its schema cache a few seconds after a
migration; if the feature still errors, wait a moment and try again.

`0010` is the one exception to that pattern, and it **fails closed**: every order
now records the version of the terms its buyer accepted, so until the columns
exist checkout cannot save an order at all. The buyer sees a clean "could not
start the order" message rather than a crash, but nothing sells. Run it before
the deploy that introduces it. `npm run preflight` reports it as a blocker.

`0011` only rewrites the wording of the two seeded licence tiers, so skipping it
costs you the clauses rather than the store — but they are the clauses that make
a licence enforceable, so do not skip it. It deliberately overwrites those two
tiers; if you have edited the wording at `/admin/licenses`, copy your version out
first. Terms already snapshotted onto past orders are never touched.

`0014` is reporting only, and nothing customer-facing depends on it. Without it
`/admin/analytics` says which file to run and the overview stats read zero, with
a line above them saying why. Nothing else changes and nothing stops selling.

To check the SQL against a throwaway local Postgres before touching your project (requires a local `postgres`/`initdb`):

```bash
npm run validate-migrations   # every migration applies cleanly
npm run validate-reporting    # the reporting numbers are actually right
```

The second one seeds a small known catalog — beats with set play counts, a paid
order, a refunded one and an abandoned checkout — and asserts what each report
function returns. Worth running if you touch `0014`: a report that is merely
plausible is worse than no report, because you will act on it.

#### Clearing the store without touching the schema

`supabase/truncate.sql` empties the store and leaves the schema exactly as the
migrations built it — same tables, functions, triggers, policies and enums, so
there is nothing to re-apply afterwards. Use this to clear out test uploads and
sandbox orders before you start loading real beats.

```bash
npm run wipe-storage              # list every file that would go
npm run wipe-storage -- --delete  # empty covers, previews, deliverables
```

Then paste `supabase/truncate.sql` into the SQL editor and run it. Files first,
rows second, for the same reason as the full reset: SQL cannot reach the storage
backend, so clearing the rows first leaves the files with nothing pointing at
them.

Goes: every beat, tag, order, download token, play count and subscriber.
Stays: your logins and admin grants, your licence tiers and their prices, your
site settings, and the buckets themselves.

To clear only the sandbox **orders** and keep your catalogue, run just this
instead — `delete` follows each key's own rule, while `truncate ... cascade`
reaches the beats table through `order_items`:

```sql
delete from public.orders;
delete from public.webhook_events;
```

`npm run validate-truncate` proves it on a scratch database: fills every table,
runs the wipe, then checks the data is gone and the schema, tiers, settings and
admin grant are not.

#### Starting the database over

`supabase/reset.sql` drops everything the migrations create so they can be
applied again from scratch. It throws away every beat, order, tier and download
token, so only run it while you are still setting up.

Reach for `truncate.sql` above instead unless you actually need the schema
rebuilt. Emptying the store is the common case, and it does not put you in the
position of having to re-apply fourteen files in the right order.

1. **Empty the buckets first.** Under *Storage*, open `covers`, `previews` and
   `deliverables` and empty each one. Do this before the SQL: deleting the
   database rows leaves the actual files stranded in the storage backend with
   nothing pointing at them. Keep the buckets themselves — `0002_storage.sql`
   upserts them, so they do not need recreating.
2. Paste `supabase/reset.sql` into the SQL editor and run it.
3. Re-apply **every** migration in `supabase/migrations/`, in filename order —
   `0001` through `0014` — or run `supabase db push`, which does that for you.
   Stopping early leaves a database that looks fine and then fails on search,
   filters, checkout evidence or reporting, so prefer the push.
4. Re-run the create-admin command below.

The reset leaves `auth.users` alone, so your login survives and create-admin
simply re-grants it. The last line of the file deletes every login too if you
want that; it is commented out.

`npm run validate-reset` proves the cycle works by migrating a scratch database,
resetting it, and migrating it a second time.

### 4. Create your admin user

```bash
npm run create-admin -- you@studio.com 'a-long-password'
```

This creates the `auth.users` row and adds it to `public.admins`, which is what the RLS policies actually check. Re-running it with a new password resets the password. Sign in at `/admin/login`.

### 5. Stripe

1. Get `STRIPE_SECRET_KEY` from the [API keys page](https://dashboard.stripe.com/apikeys).
2. In **Settings → Payment methods**, enable what you want: cards are on by default; add Link, Apple Pay, Google Pay and Cash App Pay. No code changes are needed — `createCheckout` never sets `payment_method_types`, so Checkout renders whatever the dashboard has enabled.
3. Register the webhook (see [Webhooks](#webhooks) below) and put the signing secret in `STRIPE_WEBHOOK_SECRET`.

#### Stablecoins

Worth enabling, and the one payment method on the site that cannot be charged
back. On the same **Payment methods** page, request **Stablecoins and Crypto**.
This one is a request rather than a switch: Stripe reviews the business and asks
for an attestation on the use of funds, and it sits at *Pending* until approved.
Buyers then pay USDC from their own wallet on Ethereum, Solana, Polygon, Base or
Tempo, and it settles as dollars in your Stripe balance at a flat 1.5% — cheaper
than the 2.9% + 30¢ cards cost. You never hold a coin.

Four things to know before you turn it on:

- **There are no disputes.** Stripe's stablecoin terms say a settled payment
  cannot be cancelled or reversed and that the product does not support disputes,
  so the whole chargeback problem below simply does not apply to these orders.
  It cuts both ways: a buyer who pays the wrong invoice has no recourse except
  you.
- **Refunds go back as crypto**, to the wallet that paid, and cannot be sent to a
  card or a bank instead. `markRefunded` still records it correctly, but the
  money moves differently from every other order in `/admin/orders`.
- **Settlement is not instant** — a few seconds on Solana, up to a couple of
  minutes on Ethereum. That is already handled: the buyer lands on the success
  page in the `processing` state and the files go out when
  `checkout.session.async_payment_succeeded` arrives, the same path Cash App Pay
  uses.
- **Depeg risk is yours.** Stripe disclaims liability if USDC loses its peg
  between acceptance and conversion. Immaterial at $33 and $333, but it is their
  position rather than yours.

### 6. PayPal (optional)

Leave `PAYPAL_CLIENT_ID` / `PAYPAL_CLIENT_SECRET` empty and the PayPal button simply does not render.

1. Create a REST app at [developer.paypal.com](https://developer.paypal.com/dashboard/applications).
2. Copy the client ID and secret. Set `PAYPAL_MODE=sandbox` while testing, `live` in production.
3. Create a webhook (below) and copy its **Webhook ID** into `PAYPAL_WEBHOOK_ID` — signature verification fails without it.

#### Testing the sandbox flow

Sandbox is a completely separate PayPal world: separate credentials, separate
webhooks, and separate buyer accounts. Real PayPal logins do not work in it, and
this is the part that usually looks broken — the hosted page appears, you type
your own PayPal password, and it refuses you.

1. **Get sandbox credentials.** In the developer dashboard, switch the toggle to
   **Sandbox**, then read the client ID and secret off your app there. The live
   app's credentials will not authenticate against the sandbox API.
2. **Get a test buyer.** Under **Testing tools → Sandbox accounts** you will
   already have a Personal account. Open it, choose *View/edit account*, and note
   the email and system-generated password. That is the login you use on the
   hosted page.
3. **Register the sandbox webhook.** Webhooks are per-app, so the sandbox app
   needs its own pointing at `https://yourdomain.com/api/webhooks/paypal` with
   `CHECKOUT.ORDER.APPROVED` and `PAYMENT.CAPTURE.COMPLETED`. Put *that*
   webhook's ID in `PAYPAL_WEBHOOK_ID`. A live webhook ID with sandbox keys fails
   signature verification and the order never gets marked paid.
4. **Buy something.** Add a beat, choose PayPal, and sign in as the sandbox
   buyer. Fulfilment is identical to Stripe's from there: the webhook marks the
   order paid and the delivery email goes out for real, to whatever address you
   typed at checkout.

Two things to watch. `PAYPAL_MODE`, the client ID/secret and the webhook ID have
to be from the same world — mixing sandbox and live is the usual cause of a
payment that completes on PayPal's side but never delivers. And the sandbox is
only reachable while `PAYPAL_MODE=sandbox`; flipping it to `live` swaps the API
host, so remember to swap the credentials and webhook ID with it.

Sandbox and live can coexist safely: sandbox money is fake, but the emails and
the beats it marks as sold are real, so clear the test orders afterwards with the
`delete from public.orders` snippet above.

### 7. Email delivery (Resend)

1. Add and verify your sending domain at [resend.com/domains](https://resend.com/domains) (DKIM + SPF records).
2. Set `RESEND_API_KEY` and `EMAIL_FROM` (e.g. `"Beats <beats@yourdomain.com>"`). `EMAIL_FROM` must be on the verified domain.
3. Set `EMAIL_REPLY_TO` to a mailbox you actually read.

Without the first two values, orders still complete and the download page still
works — the email is skipped and a warning is logged.

`EMAIL_REPLY_TO` is worth setting. Resend only *sends*; the `EMAIL_FROM` address
has no inbox behind it, so a buyer who hits reply with nothing configured is
writing into a void. Setting it puts a `Reply-To` header on every email so
replies go to your real mailbox, and switches the order email's closing line to
invite a reply. Leave it empty and that line reads "Keep this email for your
records" instead, so the site never promises a reply nobody will see.

To see the emails without sending any, run the dev server and open
`/api/dev/email-preview` (the order email) or
`/api/dev/email-preview?template=recovery`. Add `?replyTo=1` to see the reply
wording. The route only exists in development.

### 8. Social links

```bash
IG_URL=https://instagram.com/yourhandle
TIKTOK_URL=https://tiktok.com/@yourhandle
X_URL=https://x.com/yourhandle
YOUTUBE_URL=https://youtube.com/@yourhandle
SOUNDCLOUD_URL=https://soundcloud.com/@yourhandle
LINKTREE_URL=https://linktr.ee/yourhandle
```

These are read on the server, so they need no `NEXT_PUBLIC_` prefix. Any button whose variable is empty is not rendered. They appear as icon buttons in the header and footer, and as text links in the footer of every customer email.

`LINKTREE_URL` is the one to keep set. Below the `sm` breakpoint the header has room for a single social button and collapses to that hub, since the full row would leave the store's name truncated on a phone; the footer still shows every account. With no Linktree configured the first account in the list stands in for it.

### 9. Run it

```bash
npm run dev
```

---

## Webhooks

Fulfilment happens entirely in webhooks, so nothing is delivered until these are registered.

### Local testing

```bash
npm run stripe:listen
```

This forwards test events to `localhost:3000/api/webhooks/stripe` and prints a `whsec_…` secret — put it in `STRIPE_WEBHOOK_SECRET` and restart the dev server. It authenticates with `STRIPE_SECRET_KEY` from `.env.local` instead of the Stripe CLI's own stored credentials, and it refuses to run against a live key.

That matters because `stripe login` saves a *restricted* key that expires after 90 days. Once it lapses, a bare `stripe listen` dies with `api_key_expired` and points at a key you never created, which is confusing. Using your test secret key sidesteps the expiry entirely; `stripe login` also fixes it, for another 90 days.

For PayPal, expose your dev server (`ngrok http 3000`) and point the sandbox webhook at the public URL — see below.

### Production

**Stripe** → *Developers → Webhooks → Add endpoint*

- URL: `https://yourdomain.com/api/webhooks/stripe`
- Events: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`, `charge.refunded`

The async events matter: Cash App Pay and crypto settle after the buyer leaves the page, so `checkout.session.completed` alone would deliver files before the money arrives.

**PayPal** → *Apps & Credentials → your app → Add webhook*

- URL: `https://yourdomain.com/api/webhooks/paypal`
- Events: `CHECKOUT.ORDER.APPROVED`, `PAYMENT.CAPTURE.COMPLETED`, `PAYMENT.CAPTURE.REFUNDED`, `PAYMENT.CAPTURE.REVERSED`, `PAYMENT.CAPTURE.DENIED`

The webhook must be created **before** you can fill in `PAYPAL_WEBHOOK_ID`: the ID is generated by PayPal when you save the webhook, so the URL comes first and the env var second. It is listed under the webhook you just created, looks like `5ML38658EU1264216`, and is not a secret — it is one half of the signature check, which calls PayPal with the ID plus the request's `paypal-*` headers.

Sandbox and live are separate apps with separate webhooks, so each has its own ID. Switching `PAYPAL_MODE` means switching `PAYPAL_WEBHOOK_ID` too, or every delivery fails verification.

Every event id is recorded in `webhook_events` before processing, so retries and duplicate deliveries cannot double-charge, double-send, or re-mint tokens.

---

## Deploying

Vercel is the path of least resistance:

1. Push the repo, then import it at [vercel.com/new](https://vercel.com/new).
2. Add every variable from `.env.example` under **Settings → Environment Variables**. Set `NEXT_PUBLIC_SITE_URL` to the real domain — emails, payment redirects and OpenGraph tags all build absolute URLs from it.
3. Deploy, then point the Stripe and PayPal webhooks at the production domain and swap in the live keys and `PAYPAL_MODE=live`.

Storage stays with Supabase, so a deploy never touches your audio files.

### Pre-deploy check

```bash
npm run lint && npm run typecheck && npm run build
```

### Going live

`npm run preflight` reads `.env.local` and checks the things that are invisible
until a customer hits them: missing migrations, a half-configured payment
provider, a public deliverables bucket, no admin user, a site URL that would put
an ngrok address in a delivery email. Run it once against your local file, then
again with the production values pulled down (`vercel env pull .env.local`) once
the real keys are in place.

Work through this in order. Nothing here is optional if real money is involved.

**Database**

- [ ] Every migration has run. `preflight` names any that have not.
- [ ] The `deliverables` bucket is **private**. If it is public, every paid file
      is downloadable by anyone who guesses a URL.
- [ ] You have a database backup schedule. Supabase's free tier keeps daily
      backups for seven days; paid plans go further. Orders and download tokens
      are the rows you cannot recreate.

**Money**

- [ ] Live Stripe keys in, and a webhook endpoint created against the real
      domain — the signing secret from the dashboard endpoint, not the one the
      CLI prints. A test-mode secret on live keys means paid orders are never
      fulfilled and the buyer waits for an email that never comes.
- [ ] `PAYPAL_MODE=live` with live credentials, and `PAYPAL_WEBHOOK_ID` set.
- [ ] Buy something. Use a real card for the smallest tier, confirm the email
      arrives, download the file, then refund yourself from the dashboard. This
      is the only test that exercises the whole chain.
- [ ] Buy an exclusive the same way and confirm the beat stops being purchasable
      afterwards.

**Email**

- [ ] A verified sending domain in Resend, and `EMAIL_FROM` on that domain.
      Until then Resend only delivers to your own address, so every buyer's
      files silently go nowhere.
- [ ] SPF and DKIM records published. Without them, delivery lands in spam,
      which for this store is the same as not sending at all.
- [ ] `EMAIL_REPLY_TO` is an address you actually read.

**Site**

- [ ] `NEXT_PUBLIC_SITE_URL` is the real `https://` origin.
- [ ] Domain attached and serving over HTTPS. The build sends HSTS with a
      two-year max-age, so make sure the certificate is sound before pointing
      the domain here.
**Legal**

- [ ] `LEGAL_JURISDICTION` set. Without it the terms name no governing law and no
      court, which is the clause that decides where you can enforce a licence at
      all. `preflight` treats this as a blocker.
- [ ] `LEGAL_ENTITY` set to your own legal name or your company, so the contract
      is with a person rather than a brand.
- [ ] `LEGAL_CONTACT_EMAIL` (or `EMAIL_REPLY_TO`) is an inbox you read, since it
      is where copyright complaints and data requests are sent.
- [ ] Read `/terms`, `/privacy` and `/licenses` end to end. They are drafted to be
      enforceable and to match what the code actually does, but they are not legal
      advice — the licence text is what you would be taking to a lawyer or a
      court, so it is worth an hour of a real one's time.
- [ ] Register your copyrights. This is the highest-leverage thing on the whole
      list and it is not something the site can do for you: in the US, timely
      registration with the Copyright Office is what unlocks statutory damages and
      attorney's fees. Without it, an infringement claim is worth roughly the
      licence fee, which is rarely worth pursuing.

**Chargebacks**

- [ ] Turn on 3-D Secure in Stripe (Radar rule: request 3DS when supported). On a
      successfully authenticated payment, liability for a "not authorised" dispute
      moves to the card issuer. This is the only setting that actually stops a
      class of chargeback rather than helping you win it.
- [ ] Set a clear statement descriptor in Stripe, something a buyer recognises on
      a statement. Unrecognised descriptors are a common cause of disputes.
- [ ] Read one order's **Dispute evidence** panel in `/admin/orders/<id>` before
      you need it, so you know what you are pasting when a dispute lands. There is
      a deadline, usually 7–21 days, and it is short.
- [ ] Enable [stablecoins](#stablecoins) if you have not. It is the only payment
      method here with no dispute right attached, and it is cheaper than cards. It
      does not reduce the exposure on the rest of your volume — cards and PayPal
      keep their dispute rights regardless — so treat it as one more way to be
      paid safely rather than a fix for chargebacks.

**After launch**

- [ ] Watch the first few real orders in `/admin/orders` and confirm each one
      reaches `paid` with a download token.
- [ ] Set up [Housekeeping](#housekeeping) so abandoned uploads clear themselves.

---

## Your own domain

Registered with GoDaddy, hosted on Vercel. Two ways to wire it up; the first is
less to go wrong.

**In Vercel:** open the project, then *Settings → Domains*, add both
`m3beatz.com` and `www.m3beatz.com`, and leave the redirect pointing whichever
way you prefer. Vercel then shows the exact records to create. Keep that tab open.

### Option A — point the records at Vercel (keep GoDaddy as your DNS)

In GoDaddy, open *My Products → your domain → DNS → Manage zones*, then:

1. Find the existing `A` record for `@` (GoDaddy pre-fills one pointing at a
   parking page) and **edit** it rather than adding a second: set the value to
   the IP Vercel shows, currently `76.76.21.21`.
2. Find or add the `CNAME` for `www` and set it to the target Vercel shows,
   usually `cname.vercel-dns.com`.
3. Delete GoDaddy's parking records if any remain — a leftover `A` record for `@`
   will send some visitors to the old page at random, and it looks like an
   intermittent outage rather than a DNS mistake.

Leave the TTL at 1 hour. Nothing else in the zone needs touching, which matters
if you already have email on this domain: **do not remove the `MX` records or the
`TXT` record holding your SPF entry.**

### Option B — hand DNS to Vercel (nameserver change)

Vercel can run the whole zone instead. It shows you two nameservers; in GoDaddy
go to *DNS → Nameservers → Change → I'll use my own nameservers* and enter them.

This is tidier long-term, but it moves **every** record, so any email or other
service on this domain has to be recreated in Vercel first or it stops working
the moment the change propagates. If the domain only serves this site, prefer
this option; if it also carries email, prefer Option A.

### Then

1. Wait for propagation. Usually minutes, up to a couple of hours; Vercel's
   Domains page shows *Valid Configuration* when it is done and issues the TLS
   certificate automatically. If it sticks on invalid for more than an hour,
   check for a duplicate `A` record on `@`.
2. Set `NEXT_PUBLIC_SITE_URL` to `https://m3beatz.com` in Vercel's environment
   variables and **redeploy**. It is read at build time, and every download link,
   payment redirect and link preview is built from it. Until you do this, emails
   keep pointing at the old address.
3. Re-point the Stripe and PayPal webhooks at the new domain and update
   `STRIPE_WEBHOOK_SECRET` with the new endpoint's secret.
4. Verify the same domain in Resend and publish the SPF/DKIM records it gives
   you, so delivery emails come from your own address rather than a shared one.
5. `npm run preflight` once more.

One thing to know: the site sends `Strict-Transport-Security` with a two-year
max-age in production, which tells browsers to refuse plain HTTP on this domain
for that long. That is what you want for a store taking payments, but it means
the domain is committed to HTTPS — fine on Vercel, which never serves it any
other way.

---

## Housekeeping

Every upload reaches storage before the beat row is written, so abandoning the
new-beat form strands the audio, the artwork and the copy of the preview.
Nothing points at them and they never get served, but they are billed.

`/api/maintenance/prune-uploads` clears them out. It only ever touches folders
whose name is not a current beat id, and only when nothing in the folder has been
touched for 24 hours, so an upload for a beat you save moments later is never at
risk.

Run it by hand any time (the app has to be running — `npm run dev` locally):

```bash
npm run prune-uploads              # list what would go
npm run prune-uploads -- --delete
```

### Letting the database run it nightly

`0006_maintenance.sql` schedules the sweep with `pg_cron`, which lives in your
database and is the only clock this project has. The sweep itself cannot be done
in SQL — Storage keeps its metadata in Postgres but the files live elsewhere, and
deleting from `storage.objects` directly is blocked precisely because it would
leave the file behind — so the job calls the endpoint above.

1. Put a long random string in `MAINTENANCE_SECRET` (both `.env.local` and
   Vercel), then redeploy:

```bash
openssl rand -hex 32
```

2. In the Supabase SQL editor, store the site URL and that same secret in the
   Vault, so the schedule reads them at run time and rotating either one does not
   mean rescheduling anything:

```sql
select vault.create_secret('https://m3beatz.com', 'site_url');
select vault.create_secret('paste-the-same-secret-here', 'maintenance_secret');
```

3. Run `0006_maintenance.sql`. It reports what it did; if the secrets are
   missing it says so and schedules nothing rather than half-configuring itself.

To check on it:

```sql
select jobname, schedule, active from cron.job;
select status, start_time, return_message
from cron.job_run_details order by start_time desc limit 5;
```

Each run also logs a line to your Vercel function logs saying how much it
removed.

---

## Day-to-day use

### Publishing a beat

`/admin/beats/new`:

The form runs top to bottom in the order the work happens, on a phone and on a desktop alike:

1. **Drop the beat audio.** The title fills itself in from the filename, the duration is read in the browser, and a copy of the file lands in the private deliverables bucket so buyers get it without you uploading twice. Every tier switches on at its default price, with Lease shipping the track and Exclusive shipping everything.
2. Add cover art (optional), BPM, key, description, and tags. Typing a tag that does not exist yet creates it.
3. Add any extra deliverables — a WAV, a stems ZIP. These go browser-direct to Storage over a resumable (TUS) connection, so a dropped connection resumes instead of restarting, and the 1MB Server Action body limit never comes into play. Anything new joins the Exclusive tier automatically; tick it into Lease yourself if you want it there.
4. Adjust the per-tier prices and file selections if the defaults are not right.
5. **Publish**. The beat is live at `/beats/<slug>` — that is the link to put in a bio or caption, and it unfurls with the cover art.

The copy taken at step 1 is a snapshot: replacing the preview later swaps the copy too, but changing the preview after a sale never rewrites what an existing buyer downloaded. If you want buyers to receive something other than the file you stream — a tagged preview versus a clean master — remove the auto-added file and upload the clean one yourself.

Uploads reach Storage before the beat is saved, so abandoning the form strands the files. `npm run prune-uploads` lists anything no longer attached to a beat, and `npm run prune-uploads -- --delete` clears it.

### What a visitor can do while listening

- **Tempo and key narrow the grid to what is actually usable.** A verse sits in one key at one tempo, so a beat outside either is not a candidate however well it matches the words in the search box. Both bounds of the BPM range stand alone — a minimum with no maximum is "this and faster" — and a range entered backwards is read the way it was meant. A beat with no BPM recorded falls outside every range rather than being kept on a guess. The key dropdown is built from the keys the published catalogue is actually in, so it never offers one that leads nowhere, and it matches however the key was typed into the beat form: "F# Minor" and "f# minor" are one option and one filter. Ordering by price is gone — with one lease price across the catalogue it sorted the grid arbitrarily — and **Least played** replaces it, which is the only ordering that surfaces beats the grid has never shown anybody.
- **Shuffle** (the button beside the sort menu) reorders the whole result set, not the rows on screen. It picks a seed and hands it to the database, which orders by hashing that seed against each beat id; every later page of the same shuffle uses the same seed, so paging never repeats or skips a beat. Pressing it again deals a new order. It respects whatever search and tags are active, so shuffling a filtered view shuffles only the matches. Choose any option in the sort menu to leave shuffle.
- **Playback runs past the loaded rows.** A queue started from the grid carries the query it came from, so when it reaches the end of what has been scrolled to, it fetches the next page itself and keeps going to the end of the catalogue. Nobody has to scroll to keep the music playing.
- **Repeat** loops the current beat. It sets `loop` on the audio element rather than restarting on `ended`, so the repeat is gapless.
- **Lyrics.** The notepad button on a card, on a beat page and in the player bar opens a per-beat scratch pad, saved in this browser under `m3-lyrics-v1` and reloaded on the next visit. The button fills in green once a beat has something written against it, which is the only index of the notes there is — see [Notes and known edges](#notes-and-known-edges) for what that costs.
- **Starring.** The star on a card or a beat page saves it to `/starred`, reachable from the star in the header, which fills in once something is saved. The list lives in this browser under `m3-starred-v1`, capped at 300 with the oldest star dropped past that (`lib/starred/limits.ts`); nothing is uploaded and no account is involved, so it does not follow anybody to another device. The view is the storefront grid narrowed to that list — the same search, tag filters, ordering, paging and playback — which is why the list is posted to `/api/beats/starred` and answered by the database rather than filtered in the browser. It opens in the order things were starred, newest first, and an unpublished or deleted beat drops out of it by itself.
- **The player bar carries the same controls at every width.** Below `md` the progress line along its top edge *is* the scrubber: it is a full-width touch strip, so a track can be moved through from anywhere on the site without opening the beat page. From `md` up that strip is gone and the slider in the row is the only progress control. On a phone the transport drops to a second, centred row rather than shrinking — five controls, a title and the license button do not fit across 390px — which is what the taller bottom spacer in `app/(store)/layout.tsx` leaves room for.

### License tiers

Two tiers ship by default, on **identical terms**. You stay the author of the instrumental and keep a 33% songwriting/publishing share at both tiers. The only difference is exclusivity:

| Tier | Price | What it changes |
| --- | --- | --- |
| **Lease** | $33 | Non-exclusive. The beat stays on sale to other artists. |
| **Exclusive** | $333 | The beat comes off the market permanently and is never licensed again. |

`/admin/licenses` edits the templates (name, terms, default price, exclusive flag), and a per-beat price overrides the default.

When a tier flagged exclusive is bought, `fulfillOrder` stamps `sold_exclusive_at` on the beat and deactivates every tier on it. The beat **stays published and visible** — the preview still plays and old links still resolve — but it is badged *Sold*, shows no price, and both the checkout page and the order-creation code refuse it. Leases sold before that point stay valid.

The royalty split lives in the tier terms text, not in code, so change it at `/admin/licenses` if 33% isn't what you want. It is also stated in prose on `app/(store)/licenses/page.tsx` and `app/(store)/terms/page.tsx`, so change it in those two files too, and bump `TERMS_VERSION` in `lib/legal/terms.ts`: a different split is a different deal, and the version is the only thing that later tells you which one a given order agreed to. Migration `0013_royalty_share.sql` is the worked example, down to leaving the snapshots on existing orders alone.

Each tier's terms are snapshotted onto the order item at checkout and included in the delivery email, so the buyer's copy is fixed at the moment of sale and later edits never change what was already sold. That snapshot is the contract — which is why the shipped wording (migration `0011`) covers the things a summary leaves out: that the licence is perpetual but conditional on the payment staying cleared, what happens on breach and how long there is to fix it, that the beat may not be used to train a model, that the buyer indemnifies you for what they release, and which law governs it. If you rewrite a tier at `/admin/licenses`, keep those clauses; `preflight` warns when a tier has lost the payment-reversal one.

### Multi-file orders

### What a buyer's files are called

Never what you uploaded. `lib/orders/filenames.ts` rebuilds every delivered name from the beat itself as `<title>_<bpm>_<key> [Prod. M3 Beatz].<ext>` — `redredred_129_Dm [Prod. M3 Beatz].mp3` — so a working name from a DAW bounce never reaches a buyer, and two beats bought together are named consistently. The extension is kept from the upload, because that is the only honest record of what the file actually is. A written key is reduced to one token, with major left unmarked as producers write it: "D minor" becomes `Dm`, "F# major" becomes `F#`. A beat with no tempo or key recorded drops that part rather than leaving a gap. Two files of the same type on one tier are numbered. The same name is used on the download page, on the success page, in the archive, and in the `Content-Disposition` the browser saves under.

Worth knowing if you touch that last part: the storage client's own `download` option escapes the name twice, which delivered `%5BProd. M3 Beatz%5D` instead of `[Prod. M3 Beatz]`. `app/api/download/[token]/route.ts` appends the parameter itself for that reason.

### Multi-file orders

Whenever a link holds more than one file, `/download/[token]` offers **Download all**, which streams `/api/download/[token]/zip`. The archive is written in store mode because mp3 and wav do not compress, and files are piped straight from storage to the buyer rather than assembled in memory, so a stems-heavy order cannot exhaust the server. One archive counts as **one** use of the link no matter how many files it holds; every file still gets its own row in `download_events`. Orders with more than one purchased license are laid out as one folder per license.

### When a buyer loses their email

Point them at `/orders/lookup` — they enter their address and get fresh links for every paid order. It is rate limited (3 per address per 15 minutes) and answers identically whether or not the address has orders, so it cannot be used to find out who bought what.

From `/admin/orders/[id]` you can resend the delivery email, fulfil an order by hand if a webhook was missed, or mark it refunded (which revokes its download tokens).

### Reading the numbers

`/admin/analytics` answers one question — which plays turn into sales — over 7, 30 or 90 days, or all time.

- **Best converters** ranks published beats by licenses sold per hundred plays, ignoring anything under 5 plays in the window so a single lucky sale cannot top the table at 100%. This is the list that says what to make more of.
- **Played, never sold** is the same data read backwards: people listened and did not buy. Each row links to the beat, because the fix is usually a cheaper tier or a preview that reaches the hook sooner. A refunded or disputed order does not count as a sale here, so a charged-back beat correctly shows up as unsold.
- **By tag, tempo and key** is where a production decision actually comes from. One beat converting well is luck; a tempo band converting well across several beats is a direction. Tag rows count a beat once per tag it carries, so their plays deliberately do not sum to the store total — they are for comparing tags against each other, not for adding up.
- **Stalled at the payment step** totals checkouts that started and never paid. A few are people changing their mind; a run of them means the payment page is the problem.

Every figure is aggregated by Postgres, not in the page. That is a correctness point rather than a performance one: counting rows in JavaScript means fetching them, and PostgREST caps a response at 1000 rows, so the old overview totals would have quietly drifted downward as the catalog grew past that with nothing to show they had.

Traffic — visitors, countries, referrers — is Vercel Web Analytics, mounted in `app/(store)/layout.tsx` rather than the root layout. Two reasons: `/admin` is not measured, so your own browsing stays out of the numbers, and it is cookieless, so there is no consent banner in front of somebody who came to listen. There is no advertising pixel anywhere on the store, and adding one would contradict `/privacy` as written.

---

## Changing the look

The theme is black, matrix-terminal green and a deep electric violet, and it is driven almost entirely from the `@theme` block at the top of `app/globals.css`. Change a colour there and it propagates across the store, the admin dashboard and the error pages, because nothing hard-codes a hex value.

- **Colours.** `--color-accent` is the green that carries every interactive state; `--color-volt` is the violet used sparingly for exclusivity and contrast. `--color-ink` / `--color-surface-*` are the backgrounds, `--color-fg-*` the three text weights.
- **Type.** Headings, buttons, labels and data all use JetBrains Mono (`--font-display` / `--font-mono`); running prose uses Geist Sans (`--font-sans`). Both are loaded in `app/layout.tsx`, and the font classes must stay on `<html>` — the theme tokens are declared on `:root` and cannot read a variable defined on `<body>`.
- **Motion and texture.** The reusable effects are utilities in the same file: `card-live` (lift plus glow on hover), `sweep` (light passing over an element), `scanlines`, `glow-text`, `caret` (blinking terminal cursor) and `label-mono` (the uppercase machine label). Every decorative animation is disabled under `prefers-reduced-motion`.
- **The rain.** `components/layout/MatrixRain.tsx` is a single throttled canvas, mounted once in `app/(store)/layout.tsx` and fixed to the whole viewport so it runs edge to edge behind every public page. Drop the `opacity-[0.10]` on that element, or delete it, if you want it calmer.
- **Logo and icons.** `app/icon.png` (browser tabs) and `app/apple-icon.png` (iOS home screens) are the logo exactly as supplied — white mark on transparency, served as-is. Replace either file to change the icon; Next.js picks them up by filename, so there is nothing to wire up. Worth knowing: because the mark is transparent it takes the colour of whatever sits behind it, so it reads clearly in a dark tab strip and faintly in a light one.
- **Emails.** `lib/email/theme.ts` holds the palette, the type stacks and the shared layout, so the order email and the download-links email cannot drift apart. They stay light on purpose — mail clients invert dark layouts unpredictably — and carry the identity in the black masthead, the mono type and the green accent. That accent only ever sits behind black text, matching the site's primary button; white on it is unreadable.
- **Words — or the lack of them.** The storefront is deliberately close to wordless: the grid is the pitch, so there is no headline, no strapline and no explanatory paragraph. The hero above the grid is opt-in — whatever you type at `/admin/settings` appears there, and leaving those fields empty renders nothing at all. `lib/config/site.ts` holds the name plus the tagline and description used for the browser tab, search results and link previews; none of it is rendered as body copy. The pages that do explain themselves at length — `/terms`, `/privacy`, `/licenses` — stay that way on purpose.

---

## Notes and known edges

- **Previews are the full beat, and the `previews` bucket is public.** That is a deliberate choice: anyone who wants to record what they stream can, and the terms gate plus the license terms are what deters it rather than a watermark. If you ever change your mind, the place to do it is step 1 of the beat form — remove the auto-added copy and upload a clean master separately, so the file you stream and the file you sell differ.
- **Deliverables are never exposed by URL.** The only route to them is a token check followed by a redirect to a 60-second signed URL. Tokens are stored as SHA-256 hashes, so a leaked database dump yields no working links.
- **Rate limiting lives in Postgres,** so the counters are shared by every server instance and survive a cold start. They cover checkout, the admin login, the download routes and the recovery form. They are fixed-window, which lets a caller spend a full window's budget at the boundary of the previous one — fine here, worth revisiting if you ever rate-limit something expensive. Most limits fail *open*, because a database that cannot count cannot serve the page either and refusing a buyer their own files over an unrelated outage is the worse failure; the login and the recovery form fail *closed*, because there the limit is the only thing standing between someone and unlimited attempts.
- **The catalogue is paged in the database.** `browse_beats` does the text match, tag filter, tempo range, key filter, ordering, total and one page of rows in a single call, so a page costs the same at five thousand beats as at fifty. The grid fetches pages over `fetch` rather than navigating, because a navigation would unmount the player and stop the track.
- **Search matches titles, tags, key, BPM and descriptions,** with the last word treated as a prefix so results appear while you type. Titles and tags outrank descriptions. Tag names are copied onto the beat row by trigger — that is what makes a tag search one index lookup instead of a join per candidate.
- **`database.types.ts` is hand-written.** After changing a migration, update it to match, or regenerate with `supabase gen types typescript`.
- **Security headers are production-only.** `next.config.ts` sends HSTS, a Content-Security-Policy, `nosniff`, `DENY` framing and a permissions policy, but skips all of it in development where fast refresh needs websockets and `eval`. The policy allows inline scripts because Next.js inlines its hydration bootstrap; adding a third-party script means widening `script-src`, and embedding anything means loosening `frame-ancestors`.
- **Exclusive checkouts hold the beat for 3 minutes.** A hold only decides who may *start* paying; whoever's payment clears first gets the beat, so a slow buyer is never turned away. If a second buyer somehow pays for the same exclusive, fulfilment refuses to deliver and the order is flagged for a refund rather than selling the same rights twice.
- **There is no marketing list.** The opt-in box is not currently shown at checkout, so every buyer's address lands in `public.subscribers` with `marketing_consent = false` — recorded from the order, never consented to. Nothing sends, so publishing a beat notifies nobody, and the privacy notice says exactly that. To start a list, put the box back in `CheckoutForm`, send `consent: true`, and export only the consenting rows to Resend Broadcasts; the schema is shaped for it but the wiring is not written.
- **Download links last a week and 25 uses.** Neither number is about storage or bandwidth — the files are served from Supabase Storage through short-lived signed URLs either way. It is about the link being a bearer token: anyone holding it downloads the beat, so the window is what stops one forwarded email from becoming permanent public distribution. 25 uses is generous for one buyer across a phone, a laptop and a studio machine, and small enough that a link posted publicly stops working quickly. Nothing is lost when it expires — `/orders/lookup` mints a fresh link on demand for any address that has paid, so an expired link costs a buyer one form, not their purchase. Both are env vars — `DOWNLOAD_LINK_TTL_HOURS` (168) and `DOWNLOAD_MAX_USES` (25) — so loosen them without touching code.
- **Lyrics notes never leave the device.** They are held in `localStorage`, not in the database and not against an account, which is what lets somebody write over a preview without signing up — and means the notes do not follow them to another browser, and clearing site data loses them. Storage is a shared ~5MB per origin, so a note is capped at 10,000 characters and the store at 200 beats, oldest dropped first (`lib/lyrics/limits.ts`). If the browser refuses the write — private-mode Safari does — the pad says "not saved" rather than pretending. Cookies would have been the wrong home for this: about 4KB for the whole site, and sent up with every request.
- **Starred beats never leave the device either,** except to be searched. The list is `localStorage` under `m3-starred-v1` — no account, so no sign-up and no sync — and the only time it goes anywhere is the POST that asks the catalogue for a page of it. That is a read expressed as a POST because a few hundred beat ids do not fit in a URL, and it discloses nothing the catalogue does not already serve publicly: the ids only narrow which published beats come back. Unstarring something while looking at the starred page changes the question being asked, so the grid refetches from the first page.
- **The terms gate is client-side, the checkout agreement is not.** The gate at the door is a version string in `localStorage`, so clearing site data asks again and every public page stays statically renderable — but it is a notice, not a signature, and nothing about it is evidence. The agreement that matters is the required checkbox at checkout: it is validated server-side, and the version, timestamp, IP and user-agent are written onto the order. `TERMS_VERSION` lives in `lib/legal/terms.ts` and is shared by the gate, the checkout, the legal pages and the stored record, so all four always name the same document. Bump it when the terms change materially; a checkout submitted from a tab left open across that change is refused rather than recorded against the wrong wording.
- **Chargebacks cannot be prevented, only answered.** No merchant can disable them — the dispute right belongs to the cardholder under the card network rules, and Stripe and PayPal are obliged to honour it. What the store does instead: 3-D Secure (a Stripe dashboard setting, not code) moves liability for "not authorised" disputes to the issuer; everything else is evidence. Each order carries the terms accepted, when, and from where; the delivery timestamp; and every download with its IP. `/admin/orders/<id>` assembles that into a block to paste straight into a provider's evidence form. A dispute or a reversal also terminates the licence automatically under both tiers, revokes the download links, and leaves the order marked `disputed` — so a buyer who charges back has no licence and no files, and continued use of the beat is infringement rather than a billing argument.
- **Payment confirmations are checked against the order, not trusted.** Prices were always resolved server-side, so a mismatched amount should be impossible; fulfilment refuses to deliver on one anyway, and PayPal's echoed `custom_id` is checked so a completed capture belonging to another order cannot fulfil this one. A mismatch leaves the order undelivered and visible in `/admin` rather than resolving it either way, because every cause of one is a thing a person should look at.

## Project layout

```
app/(store)      public storefront: catalogue, starred, beat pages, checkout, downloads, legal
app/admin        dashboard, guarded by proxy.ts and re-checked in the layout
app/api          checkout, webhooks, catalogue pages, downloads, uploads, housekeeping
components       UI primitives, player, beat cards, lyrics pad, stars, admin forms
lib/beats        catalogue and admin queries, row mappers, the shared page request
lib/maintenance  the orphaned-upload sweep the scheduled job calls
lib/orders       order creation, fulfilment, delivered filenames, download tokens
lib/payments     Stripe and PayPal behind one PaymentAdapter interface
lib/supabase     public / server / service / browser clients and hand-written types
supabase/        migrations and a local validation harness
```
