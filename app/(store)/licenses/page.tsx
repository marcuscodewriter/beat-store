import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/Button";
import { Pill } from "@/components/ui/Pill";
import { getPublicLicenseTypes } from "@/lib/beats/queries";
import { siteConfig } from "@/lib/config/site";
import { formatPrice } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Licensing",
  description: `What you can do with a beat you license from ${siteConfig.name}: usage limits, credit requirements, and exclusive rights.`,
};

export const revalidate = 3600;

export default async function LicensesPage() {
  const tiers = await getPublicLicenseTypes();

  return (
    <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
      <p className="label-mono text-accent">The pact</p>
      <h1 className="mt-3 text-3xl font-bold tracking-[0.04em] uppercase sm:text-4xl">
        What you&apos;re buying
      </h1>
      <p className="mt-4 leading-relaxed text-fg-muted">
        Beats are licensed, not sold. You keep ownership of your lyrics, your vocals and your
        recording; I stay the author of the instrumental and a co-writer of whatever you build on
        it. Both tiers carry identical terms — the only thing that changes is whether anyone else
        can license the same beat after you.
      </p>

      {tiers.length ? (
        <div className="mt-10 space-y-4">
          {tiers.map((tier) => (
            <section key={tier.id} className="surface-card card-live p-6">
              <div className="flex flex-wrap items-baseline justify-between gap-3">
                <h2 className="text-xl font-bold tracking-[0.1em] uppercase">{tier.name}</h2>
                <div className="flex items-center gap-2">
                  {tier.isExclusive ? <Pill tone="volt">Exclusive</Pill> : null}
                  <span className="font-mono text-sm text-accent">
                    from {formatPrice(tier.defaultPriceCents)}
                  </span>
                </div>
              </div>

              {tier.summary ? <p className="mt-2 text-sm text-fg-muted">{tier.summary}</p> : null}

              {tier.terms ? (
                <div className="mt-4 space-y-2 border-t border-line pt-4 text-sm leading-relaxed whitespace-pre-line text-fg-muted">
                  {tier.terms}
                </div>
              ) : null}
            </section>
          ))}
        </div>
      ) : (
        <p className="surface-card mt-10 p-6 text-sm text-fg-muted">
          License tiers appear here once they are configured in the dashboard.
        </p>
      )}

      <section className="mt-12 space-y-6 text-sm leading-relaxed text-fg-muted">
        <div>
          <h2 className="text-lg font-semibold text-fg">Royalties, on both tiers</h2>
          <p className="mt-3">
            I am a 33% co-writer of any song built on one of my beats and I&apos;m owed{" "}
            <strong className="text-fg">33% of its songwriting and publishing royalties</strong>.
            Your master royalties — what your recording itself earns from streams and sales — are
            entirely yours. Buying exclusive does not change this.
          </p>
          <p className="mt-3">
            When you release, register the song with your distributor or PRO listing{" "}
            <strong className="text-fg">{siteConfig.name}</strong> for that 33% writer share. Never
            register the instrumental on its own in your name.
          </p>
        </div>

        <div>
          <h2 className="text-lg font-semibold text-fg">Rules on both tiers</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5">
            <li>
              Credit the production as <strong className="text-fg">{siteConfig.name}</strong> in the
              title or description of anything you release.
            </li>
            <li>
              You may not sell, redistribute or license the instrumental on its own, claim sole
              authorship of it, or register it with a content-ID system as your own work.
            </li>
            <li>
              You may not use a beat or its stems to train or fine-tune an AI model, or put them
              in a dataset.
            </li>
            <li>
              Licenses are non-transferable. If your release moves to a label, the label needs its
              own license.
            </li>
            <li>
              You may not use the beat in a way that is unlawful, or that implies I endorse a
              product, campaign or organization.
            </li>
          </ul>
        </div>

        <div>
          <h2 className="text-lg font-semibold text-fg">The license depends on the payment</h2>
          <p className="mt-3">
            Both tiers are conditional on the payment clearing and staying cleared. If it is
            reversed, charged back or reclaimed, the license ends at that moment, the download links
            stop working, and any further use of the beat is infringement — pursued with takedowns
            and a claim. If something is wrong with a charge, email me and I will sort it out.
          </p>
        </div>

        <div>
          <h2 className="text-lg font-semibold text-fg">Previews</h2>
          <p className="mt-3">
            Previews stream the whole beat so you can decide properly. Hearing one licenses nothing:
            recording, ripping or releasing a preview is infringement, exactly as it would be
            without one.
          </p>
        </div>

        <div>
          <h2 className="text-lg font-semibold text-fg">The difference: exclusivity</h2>
          <p className="mt-3">
            A <strong className="text-fg">lease</strong> is non-exclusive. I can keep licensing the
            same beat, so another artist may release a song over it too.
          </p>
          <p className="mt-3">
            <strong className="text-fg">Exclusive</strong> takes the beat off the market the moment
            your payment clears, and nobody can license it after you. There are no caps on streams,
            sales, videos, performances, broadcast or sync. The beat stays on the site marked sold so
            existing links keep working, but it can never be bought again. Any leases sold before
            your purchase stay valid under their original terms, and I&apos;ll tell you what was
            already licensed.
          </p>
        </div>

        <div>
          <h2 className="text-lg font-semibold text-fg">Refunds</h2>
          <p className="mt-3">
            These are digital files delivered instantly, so purchases are final. If a download is
            broken, corrupted or the wrong file, email me and I&apos;ll fix it or refund you.
          </p>
        </div>
      </section>

      <div className="mt-12 flex flex-wrap gap-3">
        <ButtonLink href="/">Browse beats</ButtonLink>
        <ButtonLink href="/orders/lookup" variant="ghost">
          Find my downloads
        </ButtonLink>
      </div>
    </div>
  );
}
