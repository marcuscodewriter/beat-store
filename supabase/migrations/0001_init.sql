-- ===========================================================================
-- Beat store core schema
-- ===========================================================================
create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.beat_status as enum ('draft', 'published', 'archived');
create type public.tag_kind as enum ('genre', 'mood', 'artist', 'instrument', 'other');
create type public.beat_file_kind as enum ('mp3', 'wav', 'stems', 'other');
create type public.order_status as enum ('pending', 'paid', 'failed', 'refunded', 'expired');
create type public.payment_provider as enum ('stripe', 'paypal');
create type public.discount_kind as enum ('percent', 'amount');

-- ---------------------------------------------------------------------------
-- Shared helpers
-- ---------------------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- Admin membership is an explicit table rather than "any authenticated user",
-- so a leaked anon signup can never gain write access.
create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text,
  created_at timestamptz not null default now()
);

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.admins a where a.user_id = auth.uid());
$$;

-- ---------------------------------------------------------------------------
-- Tags
-- ---------------------------------------------------------------------------
create table public.tags (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  kind public.tag_kind not null default 'genre',
  created_at timestamptz not null default now()
);

create unique index tags_name_kind_key on public.tags (lower(name), kind);

-- ---------------------------------------------------------------------------
-- Beats
-- ---------------------------------------------------------------------------
create table public.beats (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  description text,
  bpm integer check (bpm is null or (bpm between 20 and 400)),
  musical_key text,
  -- Storage object paths. Covers and previews live in public buckets; the
  -- deliverable files are tracked in beat_files and never publicly readable.
  cover_path text,
  preview_path text,
  duration_seconds numeric(8, 2),
  status public.beat_status not null default 'draft',
  is_featured boolean not null default false,
  -- Set when an exclusive license sells; the beat then stops being purchasable.
  sold_exclusive_at timestamptz,
  play_count integer not null default 0,
  currency text not null default 'USD',
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.beats
  add column search_vector tsvector
  generated always as (
    to_tsvector(
      'english',
      coalesce(title, '') || ' ' || coalesce(musical_key, '') || ' ' || coalesce(description, '')
    )
  ) stored;

create index beats_status_idx on public.beats (status, published_at desc nulls last);
create index beats_featured_idx on public.beats (is_featured) where is_featured;
create index beats_search_idx on public.beats using gin (search_vector);

create trigger beats_touch_updated_at
  before update on public.beats
  for each row execute function public.touch_updated_at();

create or replace function public.stamp_published_at()
returns trigger
language plpgsql
as $$
begin
  if new.status = 'published' and new.published_at is null then
    new.published_at = now();
  end if;
  return new;
end;
$$;

create trigger beats_stamp_published_at
  before insert or update of status on public.beats
  for each row execute function public.stamp_published_at();

create table public.beat_tags (
  beat_id uuid not null references public.beats (id) on delete cascade,
  tag_id uuid not null references public.tags (id) on delete cascade,
  primary key (beat_id, tag_id)
);

create index beat_tags_tag_idx on public.beat_tags (tag_id);

-- ---------------------------------------------------------------------------
-- Licensing
-- ---------------------------------------------------------------------------

-- Reusable templates: the terms and default price for "MP3 Lease", "Exclusive"
-- and friends live here once, instead of being retyped per beat.
create table public.license_types (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  summary text,
  terms text,
  default_price_cents integer not null default 0 check (default_price_cents >= 0),
  is_exclusive boolean not null default false,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger license_types_touch_updated_at
  before update on public.license_types
  for each row execute function public.touch_updated_at();

-- Every deliverable uploaded for a beat.
create table public.beat_files (
  id uuid primary key default gen_random_uuid(),
  beat_id uuid not null references public.beats (id) on delete cascade,
  kind public.beat_file_kind not null,
  storage_path text not null,
  filename text not null,
  size_bytes bigint,
  content_type text,
  created_at timestamptz not null default now()
);

create index beat_files_beat_idx on public.beat_files (beat_id);

-- Per-beat offering: which tiers are for sale and at what price.
create table public.beat_licenses (
  id uuid primary key default gen_random_uuid(),
  beat_id uuid not null references public.beats (id) on delete cascade,
  license_type_id uuid not null references public.license_types (id) on delete restrict,
  price_cents integer not null check (price_cents >= 0),
  is_active boolean not null default true,
  -- Denormalised from beat_license_files by trigger so the storefront can show
  -- "MP3 + WAV" without exposing private storage paths.
  included_formats text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (beat_id, license_type_id)
);

create index beat_licenses_beat_idx on public.beat_licenses (beat_id);

create trigger beat_licenses_touch_updated_at
  before update on public.beat_licenses
  for each row execute function public.touch_updated_at();

create table public.beat_license_files (
  beat_license_id uuid not null references public.beat_licenses (id) on delete cascade,
  beat_file_id uuid not null references public.beat_files (id) on delete cascade,
  primary key (beat_license_id, beat_file_id)
);

create or replace function public.refresh_license_formats()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  target uuid := coalesce(new.beat_license_id, old.beat_license_id);
begin
  update public.beat_licenses bl
  set included_formats = coalesce(
    (
      select array_agg(distinct bf.kind::text order by bf.kind::text)
      from public.beat_license_files blf
      join public.beat_files bf on bf.id = blf.beat_file_id
      where blf.beat_license_id = target
    ),
    '{}'
  )
  where bl.id = target;
  return null;
end;
$$;

create trigger beat_license_files_refresh_formats
  after insert or delete on public.beat_license_files
  for each row execute function public.refresh_license_formats();

-- ---------------------------------------------------------------------------
-- Orders
-- ---------------------------------------------------------------------------
create or replace function public.generate_order_number()
returns text
language plpgsql
as $$
declare
  -- Crockford-ish alphabet: no 0/1/I/O to keep codes readable over the phone.
  alphabet constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  result text := '';
begin
  for _ in 1..8 loop
    result := result || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
  end loop;
  return 'MB-' || result;
end;
$$;

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique default public.generate_order_number(),
  customer_email text not null,
  customer_name text,
  amount_cents integer not null check (amount_cents >= 0),
  currency text not null default 'USD',
  status public.order_status not null default 'pending',
  provider public.payment_provider not null,
  -- Checkout session / PayPal order id, used to correlate webhooks.
  provider_ref text,
  -- Charge / capture id, available only once money moved.
  provider_payment_id text,
  paid_at timestamptz,
  delivered_at timestamptz,
  refunded_at timestamptz,
  buyer_country text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index orders_status_idx on public.orders (status, created_at desc);
create index orders_email_idx on public.orders (customer_email);
create index orders_provider_ref_idx on public.orders (provider, provider_ref);

create trigger orders_touch_updated_at
  before update on public.orders
  for each row execute function public.touch_updated_at();

-- Emails are stored already folded so plain equality lookups can use the index
-- above, and so one buyer cannot end up with two casings of the same address.
create or replace function public.normalize_order_email()
returns trigger
language plpgsql
as $$
begin
  new.customer_email = lower(trim(new.customer_email));
  return new;
end;
$$;

create trigger orders_normalize_email
  before insert or update of customer_email on public.orders
  for each row execute function public.normalize_order_email();

-- Split from orders so a multi-beat cart needs no migration later.
-- Titles, prices and file paths are snapshotted: editing or deleting a beat
-- must never rewrite what somebody already bought.
create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  beat_id uuid references public.beats (id) on delete set null,
  beat_license_id uuid references public.beat_licenses (id) on delete set null,
  license_type_id uuid references public.license_types (id) on delete set null,
  beat_title text not null,
  beat_slug text not null,
  license_name text not null,
  license_terms text,
  unit_price_cents integer not null check (unit_price_cents >= 0),
  quantity integer not null default 1 check (quantity > 0),
  -- [{ path, filename, kind, size_bytes }]
  files jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index order_items_order_idx on public.order_items (order_id);
create index order_items_beat_idx on public.order_items (beat_id);

-- ---------------------------------------------------------------------------
-- Delivery
-- ---------------------------------------------------------------------------
create table public.download_tokens (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  -- Only the SHA-256 of the emailed secret is stored.
  token_hash text not null unique,
  expires_at timestamptz not null,
  max_uses integer not null default 25 check (max_uses > 0),
  use_count integer not null default 0,
  revoked_at timestamptz,
  last_used_at timestamptz,
  created_at timestamptz not null default now()
);

create index download_tokens_order_idx on public.download_tokens (order_id);

create table public.download_events (
  id bigint generated always as identity primary key,
  token_id uuid references public.download_tokens (id) on delete cascade,
  order_item_id uuid references public.order_items (id) on delete set null,
  file_path text,
  ip text,
  user_agent text,
  created_at timestamptz not null default now()
);

create index download_events_token_idx on public.download_events (token_id);

-- Provider event ids make fulfilment idempotent under webhook retries.
create table public.webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider public.payment_provider not null,
  event_id text not null,
  event_type text,
  payload jsonb,
  processed_at timestamptz,
  error text,
  created_at timestamptz not null default now(),
  unique (provider, event_id)
);

-- ---------------------------------------------------------------------------
-- Marketing / config (schema in place for later features)
-- ---------------------------------------------------------------------------
create table public.subscribers (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  source text,
  marketing_consent boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- A plain unique index (rather than one over lower(email)) so upserts can name
-- `email` as the conflict target; the trigger below keeps the values folded.
create unique index subscribers_email_key on public.subscribers (email);

create or replace function public.normalize_subscriber_email()
returns trigger
language plpgsql
as $$
begin
  new.email = lower(trim(new.email));
  return new;
end;
$$;

create trigger subscribers_normalize_email
  before insert or update of email on public.subscribers
  for each row execute function public.normalize_subscriber_email();

create trigger subscribers_touch_updated_at
  before update on public.subscribers
  for each row execute function public.touch_updated_at();

create table public.coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null,
  kind public.discount_kind not null,
  value integer not null check (value > 0),
  min_subtotal_cents integer not null default 0,
  max_redemptions integer,
  redemption_count integer not null default 0,
  starts_at timestamptz,
  ends_at timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create unique index coupons_code_key on public.coupons (upper(code));

create table public.site_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

create trigger site_settings_touch_updated_at
  before update on public.site_settings
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Play analytics
-- ---------------------------------------------------------------------------
create table public.beat_play_stats (
  beat_id uuid not null references public.beats (id) on delete cascade,
  day date not null default current_date,
  plays integer not null default 0,
  primary key (beat_id, day)
);

-- Callable by anon: bumps the lifetime counter and the daily rollup only.
create or replace function public.register_beat_play(target_beat_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.beats
  set play_count = play_count + 1
  where id = target_beat_id and status = 'published';

  if found then
    insert into public.beat_play_stats (beat_id, day, plays)
    values (target_beat_id, current_date, 1)
    on conflict (beat_id, day) do update set plays = public.beat_play_stats.plays + 1;
  end if;
end;
$$;

grant execute on function public.register_beat_play(uuid) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------
create or replace function public.beat_is_public(target_beat_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.beats
    where id = target_beat_id and status = 'published'
  );
$$;

alter table public.admins enable row level security;
alter table public.tags enable row level security;
alter table public.beats enable row level security;
alter table public.beat_tags enable row level security;
alter table public.license_types enable row level security;
alter table public.beat_files enable row level security;
alter table public.beat_licenses enable row level security;
alter table public.beat_license_files enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.download_tokens enable row level security;
alter table public.download_events enable row level security;
alter table public.webhook_events enable row level security;
alter table public.subscribers enable row level security;
alter table public.coupons enable row level security;
alter table public.site_settings enable row level security;
alter table public.beat_play_stats enable row level security;

-- Admins may read their own membership row; nothing else touches this table.
create policy "admins read self" on public.admins
  for select using (user_id = auth.uid());

-- Public catalogue reads.
create policy "public reads published beats" on public.beats
  for select using (status = 'published');

create policy "public reads tags" on public.tags
  for select using (true);

create policy "public reads tags of published beats" on public.beat_tags
  for select using (public.beat_is_public(beat_id));

create policy "public reads active license types" on public.license_types
  for select using (is_active);

create policy "public reads active licenses of published beats" on public.beat_licenses
  for select using (is_active and public.beat_is_public(beat_id));

create policy "public reads site settings" on public.site_settings
  for select using (true);

-- Everything else is admin-only. Storage paths, orders, tokens and webhook
-- payloads are read server-side with the service role, which bypasses RLS.
create policy "admins manage beats" on public.beats
  for all using (public.is_admin()) with check (public.is_admin());

create policy "admins manage tags" on public.tags
  for all using (public.is_admin()) with check (public.is_admin());

create policy "admins manage beat_tags" on public.beat_tags
  for all using (public.is_admin()) with check (public.is_admin());

create policy "admins manage license_types" on public.license_types
  for all using (public.is_admin()) with check (public.is_admin());

create policy "admins manage beat_files" on public.beat_files
  for all using (public.is_admin()) with check (public.is_admin());

create policy "admins manage beat_licenses" on public.beat_licenses
  for all using (public.is_admin()) with check (public.is_admin());

create policy "admins manage beat_license_files" on public.beat_license_files
  for all using (public.is_admin()) with check (public.is_admin());

create policy "admins read orders" on public.orders
  for select using (public.is_admin());

create policy "admins read order_items" on public.order_items
  for select using (public.is_admin());

create policy "admins read download_tokens" on public.download_tokens
  for select using (public.is_admin());

create policy "admins read download_events" on public.download_events
  for select using (public.is_admin());

create policy "admins read webhook_events" on public.webhook_events
  for select using (public.is_admin());

create policy "admins manage subscribers" on public.subscribers
  for all using (public.is_admin()) with check (public.is_admin());

create policy "admins manage coupons" on public.coupons
  for all using (public.is_admin()) with check (public.is_admin());

create policy "admins manage site settings" on public.site_settings
  for all using (public.is_admin()) with check (public.is_admin());

create policy "admins read play stats" on public.beat_play_stats
  for select using (public.is_admin());
