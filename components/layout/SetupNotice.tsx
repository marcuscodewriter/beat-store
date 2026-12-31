/**
 * Shown when the catalogue cannot be read at all.
 *
 * Two causes in practice, and they are worth telling apart: the Supabase
 * credentials are missing, or a migration has not been run. The second is the
 * likely one on a site that was working an hour ago, so the reason is passed in
 * rather than guessed at.
 */
export function SetupNotice({ reason }: { reason?: string }) {
  return (
    <div className="surface-card mb-8 border-warn/40 bg-warn/[0.04] p-5">
      <p className="label-mono text-warn">Catalog unavailable</p>

      {reason ? (
        <p className="mt-2 font-mono text-xs break-words text-fg-dim">{reason}</p>
      ) : null}

      <p className="mt-2 text-sm leading-relaxed text-fg-muted">
        Check that <code className="text-xs text-accent-soft">NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
        <code className="text-xs text-accent-soft">NEXT_PUBLIC_SUPABASE_ANON_KEY</code> are set, and
        that every file in{" "}
        <code className="text-xs text-accent-soft">supabase/migrations</code> has been applied — in
        order. <code className="text-xs text-accent-soft">npm run preflight</code> names whatever is
        missing.
      </p>
    </div>
  );
}
