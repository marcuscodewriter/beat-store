import type { Metadata } from "next";
import { getLegalConfig } from "@/lib/config/legal";
import { siteConfig } from "@/lib/config/site";
import { TERMS_UPDATED, TERMS_VERSION } from "@/lib/legal/terms";

export const metadata: Metadata = {
  title: "Privacy",
  description: `What ${siteConfig.name} collects, why, and who it is shared with.`,
};

export default function PrivacyPage() {
  const legal = getLegalConfig();
  const contact = legal.contactEmail;

  return (
    <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
      <p className="text-xs font-medium tracking-[0.2em] text-accent-soft uppercase">Legal</p>
      <h1 className="mt-3 text-3xl font-bold tracking-[0.04em] uppercase sm:text-4xl">Privacy</h1>
      <p className="mt-2 text-xs text-fg-dim">
        Version {TERMS_VERSION} · last updated {TERMS_UPDATED}
      </p>

      <div className="mt-10 space-y-8 text-sm leading-relaxed text-fg-muted">
        <section>
          <h2 className="text-lg font-semibold text-fg">Who holds your data</h2>
          <p className="mt-3">
            {legal.entity} is the controller of everything described here.{" "}
            {contact ? (
              <>
                Questions and requests go to{" "}
                <a href={`mailto:${contact}`} className="text-accent-soft underline">
                  {contact}
                </a>
                .
              </>
            ) : (
              "Reply to any order email to reach us."
            )}
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-fg">What is collected</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5">
            <li>
              <strong className="text-fg">Your email address and name</strong>, entered at checkout.
              The email is where files are delivered; the name is written into the license
              agreement.
            </li>
            <li>
              <strong className="text-fg">Order records</strong> — which beat, which tier, amount,
              currency, and a reference id from the payment processor.
            </li>
            <li>
              <strong className="text-fg">Your acceptance of the license</strong> — which version of
              the terms you agreed to at checkout, the time, your IP address, and your browser&apos;s
              user-agent string. This is the record of the contract, and it is what a payment dispute
              is answered with.
            </li>
            <li>
              <strong className="text-fg">Download activity</strong> — the time, file and IP address
              for each download, so a shared or abused link can be spotted.
            </li>
            <li>
              <strong className="text-fg">Aggregate play counts</strong> per beat. These are counts
              only and are not tied to a person.
            </li>
            <li>
              <strong className="text-fg">Aggregate visit counts</strong> — page views, approximate
              country, and the site that linked here. Cookieless, and not tied to a person.
            </li>
          </ul>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-fg">Why, and on what basis</h2>
          <p className="mt-3">
            Your email, name and order record are needed to perform the contract — without them
            there is nowhere to send the files and no license to point at. The acceptance record,
            download log and rate-limit counters are kept because we have a legitimate interest in
            being able to prove what was agreed, defend a chargeback, and stop the store being
            abused. Nothing here is used for advertising or profiling, and no decision about you is
            made automatically.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-fg">What is not collected</h2>
          <p className="mt-3">
            No card numbers, bank details or payment credentials reach this site — those go straight
            to Stripe or PayPal. There are no advertising trackers, no marketing pixels, and no
            cross-site tracking of any kind. Visits are counted, as described below, but nothing
            here builds a profile of you or follows you off this site.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-fg">Cookies and what your browser stores</h2>
          <p className="mt-3">
            No tracking cookies. What is stored is only what the site needs to work:
          </p>
          <ul className="mt-3 list-disc space-y-2 pl-5">
            <li>
              After a completed purchase, your email address and name are saved in a cookie so the
              checkout form can prefill next time. It is readable only by the server, not by scripts
              on the page, and it expires on its own.
            </li>
            <li>
              A session cookie exists only while the store owner is signed in to the dashboard.
            </li>
            <li>
              Your cart, your starred beats, any lyrics you write, and the fact that you accepted the
              terms are held in your own browser&apos;s local storage. None of it is ever sent to
              the server, and clearing your browser data deletes all of it.
            </li>
          </ul>
          <p className="mt-3">
            Visitor numbers are measured without cookies and without any attempt to identify you.
            No profile is built, nothing follows you to other sites, and there is no advertising
            pixel anywhere on this store.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-fg">How the site measures its own traffic</h2>
          <p className="mt-3">
            We count page views, roughly where in the world visitors are, and which links bring
            people here, so it is possible to tell whether anyone found a new beat. This is
            aggregate: it is a count of visits, not a record of yours.
          </p>
          <p className="mt-3">
            Separately, the store counts how many times each beat&apos;s preview has been started.
            That number is attached to the beat, never to a person — it is how the catalog knows
            what is popular, and it is the same figure shown publicly on a beat.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-fg">Who it is shared with</h2>
          <p className="mt-3">
            Only the services required to run the store: Supabase (database, file storage,
            authentication), Stripe and PayPal (payments), Resend (delivery email), and Vercel
            (hosting, and the cookieless traffic counting described above). Each acts on our
            instructions and receives only what it needs. Your data is never sold, and never shared
            for anyone else&apos;s marketing.
          </p>
          <p className="mt-3">
            If a payment is disputed, the order and delivery records described above are given to the
            payment processor as evidence — that is the whole reason they are kept.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-fg">Marketing email</h2>
          <p className="mt-3">
            Delivery and recovery emails are transactional and always sent, because they are how you
            receive what you bought. There is currently no marketing list and no marketing email is
            sent. If that ever changes it will be opt-in, and every message will carry an
            unsubscribe link.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-fg">How long it is kept</h2>
          <p className="mt-3">
            Order records, and the license acceptance attached to them, are kept as long as the
            license lasts and as long as tax and accounting rules require — a license is perpetual,
            so the record of it has to outlast any argument about it. Download logs are kept while
            they are useful for spotting abuse and answering disputes. Download tokens expire on
            their own, and rate-limit counters are discarded within days.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-fg">Your rights</h2>
          <p className="mt-3">
            You can ask for a copy of your data, ask for it to be corrected, ask for it to be
            deleted, or object to how it is used. Write from the address you bought with. Two limits
            are worth being straight about: the order and acceptance record for a live license
            cannot be erased while the license exists, because it is the license, and records needed
            for tax are kept for as long as the law says.
          </p>
          <p className="mt-3">
            If you are in the UK or EU and are not satisfied with how a request was handled, you can
            complain to your national data protection authority.
          </p>
        </section>
      </div>

      {/* <p className="mt-12 rounded-card border border-line bg-surface-2 p-4 text-xs leading-relaxed text-fg-dim">
        This describes what the store actually does, but it is not legal advice. If you sell into the
        EU or UK, have it reviewed against the GDPR before launch.
      </p> */}
    </div>
  );
}
