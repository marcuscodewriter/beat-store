import { HeroSettingsForm } from "@/components/admin/HeroSettingsForm";
import { getHomeHero } from "@/lib/settings/queries";
import { getSocialLinks } from "@/lib/config/site";
import { optionalEnv, paymentAvailability } from "@/lib/config/env";
import { Pill } from "@/components/ui/Pill";

function StatusRow({ label, ok, detail }: { label: string; ok: boolean; detail: string }) {
  return (
    <li className="flex flex-wrap items-center gap-3 px-4 py-3">
      <span className="min-w-0 flex-1">
        <span className="block text-sm text-fg">{label}</span>
        <span className="block text-xs text-fg-dim">{detail}</span>
      </span>
      <Pill tone={ok ? "mint" : "warn"}>{ok ? "configured" : "not set"}</Pill>
    </li>
  );
}

export default async function AdminSettingsPage() {
  const hero = await getHomeHero();
  const socials = getSocialLinks();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-lg font-bold tracking-[0.12em] uppercase">Settings</h1>
        <p className="text-xs text-fg-dim">Store copy and integration status.</p>
      </div>

      <HeroSettingsForm hero={hero} />

      <section className="space-y-3">
        <div>
          <h2 className="text-sm font-semibold">Integrations</h2>
          <p className="mt-1 text-xs text-fg-dim">
            These come from environment variables, so they change on your host rather than here.
          </p>
        </div>

        <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
          <StatusRow
            label="Stripe"
            ok={paymentAvailability.stripe}
            detail="Cards, Link, Apple Pay, Google Pay and USDC. Needs STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET."
          />
          <StatusRow
            label="PayPal"
            ok={paymentAvailability.paypal}
            detail="PayPal balance and Venmo. Needs PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET and PAYPAL_WEBHOOK_ID."
          />
          <StatusRow
            label="Email delivery"
            ok={Boolean(optionalEnv("RESEND_API_KEY") && optionalEnv("EMAIL_FROM"))}
            detail="Resend sends the download links. Needs RESEND_API_KEY and a verified EMAIL_FROM."
          />
          <StatusRow
            label="Instagram"
            ok={socials.some((link) => link.key === "instagram")}
            detail="IG_URL"
          />
          <StatusRow
            label="TikTok"
            ok={socials.some((link) => link.key === "tiktok")}
            detail="TIKTOK_URL"
          />
          <StatusRow label="X" ok={socials.some((link) => link.key === "x")} detail="X_URL" />
          <StatusRow
            label="YouTube"
            ok={socials.some((link) => link.key === "youtube")}
            detail="YOUTUBE_URL"
          />
          <StatusRow
            label="SoundCloud"
            ok={socials.some((link) => link.key === "soundcloud")}
            detail="SOUNDCLOUD_URL"
          />
          <StatusRow
            label="Linktree"
            ok={socials.some((link) => link.key === "linktree")}
            detail="LINKTREE_URL"
          />
        </ul>
      </section>
    </div>
  );
}
