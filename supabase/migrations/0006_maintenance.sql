-- ---------------------------------------------------------------------------
-- 0006: lets the database run the housekeeping.
--
-- Every upload reaches storage before the beat row is written, so abandoning the
-- new-beat form strands the audio, the artwork and the copy of the preview. They
-- are invisible in the studio and never served, but they are billed.
--
-- The sweep itself cannot be done in SQL. Storage keeps its metadata in this
-- database but the bytes live elsewhere, and deleting from storage.objects
-- directly is blocked precisely because it leaves the file behind. So the
-- schedule lives here and the work is done through the storage API by
-- /api/maintenance/prune-uploads.
--
-- Requires two secrets in Supabase Vault; see "Housekeeping" in the README.
-- Without them nothing is scheduled and nothing breaks — the sweep can still be
-- run by hand with `npm run prune-uploads`.
-- ---------------------------------------------------------------------------

do $outer$
declare
  v_site text;
  v_secret text;
begin
  -- pg_cron and pg_net are Supabase platform extensions. On a plain Postgres
  -- (the migration test harness) they are absent, and that is fine: there is
  -- nothing to schedule there.
  begin
    create extension if not exists pg_net with schema extensions;
    create extension if not exists pg_cron;
  exception
    when others then
      raise notice 'pg_cron/pg_net unavailable; skipping the maintenance schedule';
      return;
  end;

  select decrypted_secret into v_site
  from vault.decrypted_secrets where name = 'site_url';

  select decrypted_secret into v_secret
  from vault.decrypted_secrets where name = 'maintenance_secret';

  if v_site is null or v_secret is null then
    raise notice
      'vault secrets site_url and maintenance_secret are not set; skipping the maintenance schedule';
    return;
  end if;

  -- Re-running this migration should not stack up duplicate jobs.
  perform cron.unschedule('prune-orphan-uploads')
  where exists (select 1 from cron.job where jobname = 'prune-orphan-uploads');

  /*
   * 04:10 daily. Off the hour on purpose: every cron in the world fires at
   * :00, and this competes with nothing by moving ten minutes off it.
   *
   * The secrets are read at run time rather than baked into the command, so
   * rotating either one does not mean rescheduling the job.
   */
  perform cron.schedule(
    'prune-orphan-uploads',
    '10 4 * * *',
    $job$
    select net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name = 'site_url')
             || '/api/maintenance/prune-uploads?delete=1',
      headers := jsonb_build_object(
        'content-type', 'application/json',
        'authorization', 'Bearer ' ||
          (select decrypted_secret from vault.decrypted_secrets where name = 'maintenance_secret')
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 60000
    );
    $job$
  );

  raise notice 'scheduled prune-orphan-uploads nightly at 04:10 UTC';
end
$outer$;
