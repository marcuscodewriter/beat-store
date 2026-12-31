import type { ReactNode } from "react";

export function StatCard({
  label,
  value,
  detail,
}: {
  label: string;
  value: ReactNode;
  detail?: ReactNode;
}) {
  return (
    <div className="surface-card p-4">
      <p className="label-mono text-fg-dim">{label}</p>
      <p className="mt-1.5 font-mono text-2xl font-bold text-accent">{value}</p>
      {detail ? <p className="mt-0.5 text-xs text-fg-dim">{detail}</p> : null}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="surface-card flex flex-col items-center gap-3 px-6 py-14 text-center">
      <p className="font-mono text-sm tracking-[0.14em] text-accent-soft uppercase">{title}</p>
      {description ? <p className="max-w-sm text-sm text-fg-muted">{description}</p> : null}
      {action}
    </div>
  );
}
