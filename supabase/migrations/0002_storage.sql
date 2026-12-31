-- ===========================================================================
-- Storage buckets
--
--   covers       public  artwork shown in the catalogue
--   previews     public  tagged/watermarked audio used by the player
--   deliverables private the actual product, only ever reachable through a
--                        short-lived signed URL minted after payment
--
-- Note: the free plan caps every upload at 50MB regardless of the per-bucket
-- limits below, so WAV and stem packs need the Pro plan. Even on Pro, the
-- project-wide "global file size limit" in Storage settings overrides these
-- values, so raise it to at least 2GB or the deliverables limit is capped.
-- ===========================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  (
    'covers',
    'covers',
    true,
    10485760, -- 10MB
    array['image/jpeg', 'image/png', 'image/webp', 'image/avif']
  ),
  (
    'previews',
    'previews',
    true,
    52428800, -- 50MB
    array['audio/mpeg', 'audio/mp3', 'audio/mp4', 'audio/aac', 'audio/wav', 'audio/x-wav']
  ),
  (
    'deliverables',
    'deliverables',
    false,
    2147483648, -- 2GB
    null
  )
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- ---------------------------------------------------------------------------
-- Object policies
-- ---------------------------------------------------------------------------
create policy "public reads covers" on storage.objects
  for select using (bucket_id = 'covers');

create policy "public reads previews" on storage.objects
  for select using (bucket_id = 'previews');

create policy "admins read deliverables" on storage.objects
  for select using (bucket_id = 'deliverables' and public.is_admin());

create policy "admins write buckets" on storage.objects
  for insert to authenticated
  with check (bucket_id in ('covers', 'previews', 'deliverables') and public.is_admin());

create policy "admins update buckets" on storage.objects
  for update to authenticated
  using (bucket_id in ('covers', 'previews', 'deliverables') and public.is_admin())
  with check (bucket_id in ('covers', 'previews', 'deliverables') and public.is_admin());

create policy "admins delete buckets" on storage.objects
  for delete to authenticated
  using (bucket_id in ('covers', 'previews', 'deliverables') and public.is_admin());
