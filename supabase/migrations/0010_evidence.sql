-- ---------------------------------------------------------------------------
-- 0010: what the buyer agreed to, and what happened afterwards.
--
-- Two related gaps, both about being able to prove things after the fact.
--
-- First, the licence. Its terms were already snapshotted onto every order item
-- at checkout, which records what was sold, but nothing recorded that this buyer
-- accepted it: agreement lived in the visitor's own localStorage, which is not
-- evidence of anything. A licence you cannot show was accepted is a licence you
-- will struggle to enforce, and it is also the document that answers a payment
-- dispute. So the acceptance is written onto the order — which version, when,
-- from where — at the moment it is given.
--
-- Second, disputes. A chargeback is not a refund: no money has moved back yet
-- and the order is not cancelled, so neither `paid` nor `refunded` describes it,
-- and until now one arriving left the order looking perfectly delivered while
-- the download links stayed live. It gets its own status.
-- ---------------------------------------------------------------------------

/*
 * Added in a guard so the migration can be re-run. Postgres allows adding an
 * enum value inside a transaction, but the new value cannot be *used* until that
 * transaction commits — nothing below does, and the application only writes it
 * on a later request.
 */
do $$
begin
  if not exists (
    select 1
    from pg_enum e
    join pg_type t on t.oid = e.enumtypid
    where t.typname = 'order_status'
      and e.enumlabel = 'disputed'
  ) then
    alter type public.order_status add value 'disputed';
  end if;
end
$$;

alter table public.orders
  -- Which published version of the terms and licence was shown and accepted.
  -- Text rather than a foreign key: the wording is edited in the dashboard, and
  -- what matters is naming the version, not joining to a row that may have moved
  -- on since.
  add column if not exists terms_version text,
  add column if not exists terms_accepted_at timestamptz,
  -- Address and client of the acceptance. Weak identifiers on their own, which
  -- is the point: together with the timestamp they place the acceptance, and
  -- they are what a card network's evidence form asks for.
  add column if not exists terms_accepted_ip text,
  add column if not exists terms_accepted_user_agent text,
  -- When the provider told us a dispute had been opened.
  add column if not exists disputed_at timestamptz;

comment on column public.orders.terms_version is
  'Version of the terms and licence the buyer accepted at checkout.';
comment on column public.orders.disputed_at is
  'When a chargeback or PayPal dispute was opened. Download links are revoked at the same time.';

-- Disputes are read as a group when answering one, and the count over a period
-- is the number a processor cares about, so both want an index that starts with
-- the timestamp rather than a scan of every order ever placed.
create index if not exists orders_disputed_idx
  on public.orders (disputed_at desc)
  where disputed_at is not null;
