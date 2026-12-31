import Image from "next/image";
import Link from "next/link";
import { ButtonLink } from "@/components/ui/Button";
import { Pill } from "@/components/ui/Pill";
import { EmptyState } from "@/components/admin/StatCard";
import { BeatRowActions } from "@/components/admin/BeatRowActions";
import { MusicIcon } from "@/components/icons";
import { listAdminBeats } from "@/lib/beats/admin-queries";
import { formatDate, formatPrice } from "@/lib/utils";

export default async function AdminBeatsPage() {
  const beats = await listAdminBeats();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex-1">
          <h1 className="text-lg font-bold tracking-[0.12em] uppercase">Beats</h1>
          <p className="text-xs text-fg-dim">{beats.length} in the catalog</p>
        </div>
        <ButtonLink href="/admin/beats/new">Upload a beat</ButtonLink>
      </div>

      {beats.length === 0 ? (
        <EmptyState
          title="No beats yet"
          description="Upload your first beat: drop the preview, add the files buyers get, set your tier prices and publish."
          action={<ButtonLink href="/admin/beats/new">Upload a beat</ButtonLink>}
        />
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-card border border-line">
          {beats.map((beat) => (
            <li
              key={beat.id}
              className="flex flex-wrap items-center gap-x-4 gap-y-3 bg-surface px-4 py-3"
            >
              <Link
                href={`/admin/beats/${beat.id}`}
                className="flex min-w-0 flex-1 items-center gap-3"
              >
                {beat.coverUrl ? (
                  <Image
                    src={beat.coverUrl}
                    alt=""
                    width={44}
                    height={44}
                    unoptimized
                    className="size-11 shrink-0 border border-line object-cover"
                  />
                ) : (
                  <span className="flex size-11 shrink-0 items-center justify-center border border-line bg-surface-2 text-fg-dim">
                    <MusicIcon className="size-4" />
                  </span>
                )}

                <span className="min-w-0">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="truncate text-sm font-medium text-fg">{beat.title}</span>
                    {beat.status === "archived" ? <Pill>archived</Pill> : null}
                    {beat.isSoldExclusive ? <Pill tone="warn">sold exclusive</Pill> : null}
                    {!beat.hasPreview ? <Pill tone="danger">no preview</Pill> : null}
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-fg-dim">
                    /beats/{beat.slug} · {beat.bpm ? `${beat.bpm} BPM · ` : ""}
                    {beat.fileCount} file{beat.fileCount === 1 ? "" : "s"} ·{" "}
                    {beat.playCount.toLocaleString("en-US")} plays · added{" "}
                    {formatDate(beat.createdAt)}
                  </span>
                </span>
              </Link>

              <span className="text-sm text-fg-muted">
                {beat.priceFromCents === null ? (
                  <span className="text-xs text-fg-dim">no tiers</span>
                ) : (
                  <>
                    from {formatPrice(beat.priceFromCents)}
                    <span className="ml-1 text-xs text-fg-dim">
                      ({beat.licenseCount} tier{beat.licenseCount === 1 ? "" : "s"})
                    </span>
                  </>
                )}
              </span>

              <BeatRowActions
                id={beat.id}
                status={beat.status}
                isFeatured={beat.isFeatured}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
