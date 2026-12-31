import type { Metadata } from "next";
import Link from "next/link";
import { getLegalConfig } from "@/lib/config/legal";
import { siteConfig } from "@/lib/config/site";
import { TERMS_UPDATED, TERMS_VERSION } from "@/lib/legal/terms";

export const metadata: Metadata = {
  title: "Terms of service",
  description: `The terms that apply when you browse or buy from ${siteConfig.name}.`,
};

export default function TermsPage() {
  const legal = getLegalConfig();
  const contact = legal.contactEmail;
  const jurisdiction = legal.jurisdiction;

  return (
    <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
      <p className="text-xs font-medium tracking-[0.2em] text-accent-soft uppercase">Legal</p>
      <h1 className="mt-3 text-3xl font-bold tracking-[0.04em] uppercase sm:text-4xl">
        Terms of service
      </h1>
      <p className="mt-2 text-xs text-fg-dim">
        Version {TERMS_VERSION} · last updated {TERMS_UPDATED}
      </p>

      <div className="mt-10 space-y-8 text-sm leading-relaxed text-fg-muted">
        <section>
          <h2 className="text-lg font-semibold text-fg">1. Who this agreement is with</h2>
          <p className="mt-3">
            This site is operated by {legal.entity} (&ldquo;we&rdquo;, &ldquo;us&rdquo;, &ldquo;the
            producer&rdquo;). Using it in any way — browsing, streaming a preview, or buying —
            means you accept these terms and the{" "}
            <Link href="/licenses" className="text-accent-soft underline">
              license terms
            </Link>
            . If you do not accept them, do not use the site.
          </p>
          <p className="mt-3">
            You must be 18 or older to buy. If you are under 18 you may only use this site with a
            parent or guardian who agrees to these terms on your behalf and is responsible for what
            you do here.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-fg">2. Everything here is owned</h2>
          <p className="mt-3">
            Every instrumental, stem, preview, cover image and line of copy on this site is the
            producer&apos;s work and remains the producer&apos;s property. Nothing on it is free,
            royalty-free, type-beat-free, or in the public domain.
          </p>
          <p className="mt-3">
            No rights pass to you except the license you buy. Listening, downloading, paying, or
            releasing a song does not transfer ownership of a beat, and no tier — including
            exclusive — assigns the copyright in the instrumental to you.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-fg">3. Previews are not files</h2>
          <p className="mt-3">
            Previews stream the instrumental in full so you can decide whether to license it. That
            is the only reason they are there. Streaming one gives you no license of any kind, and
            an unlicensed beat is not made licensed by the fact that you were able to hear it.
          </p>
          <p className="mt-3">You may not:</p>
          <ul className="mt-3 list-disc space-y-2 pl-5">
            <li>
              record, capture, rip, screen-record, or otherwise make a copy of a preview, by any
              means and for any reason;
            </li>
            <li>
              circumvent, disable, or work around anything that controls how the audio is served, or
              use a tool built to do so — in the United States that is separately unlawful under 17
              U.S.C. § 1201, and comparable law applies in most other countries;
            </li>
            <li>
              re-upload a preview anywhere, or release, distribute, broadcast, or monetize anything
              containing one;
            </li>
            <li>
              use any audio from this site to train, fine-tune, evaluate, or benchmark a
              machine-learning or generative model, or include it in any dataset for that purpose;
            </li>
            <li>
              scrape the catalog, or use automated tools to collect the audio, artwork, or
              metadata.
            </li>
          </ul>
          <p className="mt-3">
            Each of these is copyright infringement as well as a breach of this agreement, and is
            pursued under section 9.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-fg">4. What a purchase gives you</h2>
          <p className="mt-3">
            A license to use an instrumental, on the terms of the tier you chose at checkout. The
            tiers are set out on the{" "}
            <Link href="/licenses" className="text-accent-soft underline">
              licensing page
            </Link>
            , and the copy included in your delivery email is the one that governs your purchase.
          </p>
          <p className="mt-3">
            At every tier, authorship of and copyright in the instrumental stay with the producer,
            as does a 33% songwriting and publishing share of anything you release with it. What
            exclusivity buys is that the beat is never licensed to anyone else. It is not a buyout
            of the copyright and does not change the royalty split.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-fg">5. Payment, delivery and cancellation</h2>
          <p className="mt-3">
            Payments are handled by Stripe and PayPal. Card numbers and payment credentials never
            touch this site&apos;s servers. Files are delivered by email as time-limited download
            links once the payment processor confirms the payment; if a link expires you can issue
            yourself new ones from{" "}
            <Link href="/orders/lookup" className="text-accent-soft underline">
              the recovery page
            </Link>
            .
          </p>
          <p className="mt-3">
            When you tick the box at checkout you are asking for immediate delivery and agreeing
            that you lose any statutory right to cancel or withdraw once the files have been sent.
            If you are a consumer in the UK or EU, this is the digital-content exception to the
            14-day cancellation right, and you are giving that consent knowingly. Which version of
            these terms you accepted, and when, is recorded against your order.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-fg">6. Refunds</h2>
          <p className="mt-3">
            Deliverables are digital and delivered instantly, so sales are final. A broken, corrupt
            or incorrect file is replaced, or refunded if a replacement is not possible. Contact us
            within 30 days of purchase.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-fg">7. Reversed payments and chargebacks</h2>
          <p className="mt-3">
            Your license is conditional on payment clearing and staying cleared. If a payment is
            reversed, charged back, disputed, or reclaimed for any reason, the license terminates
            automatically at that moment, and any use of the beat from then on is unlicensed.
          </p>
          <p className="mt-3">When that happens we will:</p>
          <ul className="mt-3 list-disc space-y-2 pl-5">
            <li>revoke your download links straight away;</li>
            <li>
              issue takedown notices and rights claims to streaming services, YouTube, and social
              platforms for any release that uses the beat;
            </li>
            <li>treat continued use as infringement and pursue it under section 9;</li>
            <li>decline to sell to you again.</li>
          </ul>
          <p className="mt-3">
            If something is wrong with a charge, email us first and we will fix it. A dispute raised
            without contacting us, over a beat that was delivered, is one we defend using the
            records of your order — the version of these terms you accepted, the time and address it
            was accepted from, the delivery email, and the time and address of every download. Where
            the law allows, you are responsible for the processor&apos;s dispute fees and our
            reasonable costs of responding.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-fg">8. Acceptable use</h2>
          <p className="mt-3">
            Do not attempt to bypass payment, resell or publish download links, probe or attack the
            site, interfere with its operation, or misrepresent who you are. Download links are
            issued to you for your own order; sharing one is a breach of this agreement and the link
            will be revoked.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-fg">9. Enforcement</h2>
          <p className="mt-3">
            Where we find a beat being used without a license, or outside the terms of one, we may
            issue takedown notices and platform rights claims, notify the distributor and any
            service carrying the release, terminate every license you hold, and bring a claim.
          </p>
          <p className="mt-3">
            In the United States, remedies for infringement include actual damages and the
            infringer&apos;s profits, or statutory damages under 17 U.S.C. § 504, together with
            costs and attorney&apos;s fees where they are available under 17 U.S.C. § 505. You agree
            that we may recover the reasonable legal costs of enforcing these terms or a license
            against you, so far as the law allows.
          </p>
          <p className="mt-3">
            The liability cap in section 11 limits what we owe you. It does not limit what you owe
            for infringing, and no part of it caps a claim against you at the price of a license.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-fg">10. Your side of it</h2>
          <p className="mt-3">
            Everything you make with a beat is yours to stand behind: your lyrics, your performance,
            your recording, your artwork, and how you release and market it.
          </p>
          <p className="mt-3">
            You agree to defend us against, and cover, any claim, loss, or reasonable legal cost
            arising from your use of a beat, anything you release with it, your own content, or your
            breach of these terms or a license. That includes claims about samples or material you
            added, clearances you did not obtain, and the way a release was used or promoted.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-fg">11. No warranty, and our liability</h2>
          <p className="mt-3">
            The site and the files are provided as they are. We do not promise that the site is
            always available, that a file suits a particular purpose, that a beat will earn
            anything, or that any platform will accept, keep up, or monetize your release.
          </p>
          <p className="mt-3">
            We are not responsible for what you do with a beat, or for what happens to you while
            using this site. That includes lost revenue, lost data or files, a takedown of your own
            release, a decision by a streaming service or distributor, a decision by a payment
            processor, a dispute with a collaborator, and anything done or not done by a third-party
            service we rely on.
          </p>
          <p className="mt-3">
            To the fullest extent the law allows, our total liability for any claim connected with
            this site or a purchase is limited to the amount you paid for that purchase, and we are
            not liable for indirect, incidental, special, consequential or punitive damages, or for
            lost profits, even if we were told they were possible.
          </p>
          <p className="mt-3">
            Some jurisdictions do not allow every one of these exclusions. Where that is so they
            apply only as far as the law permits, and nothing here limits liability for fraud,
            for death or personal injury caused by negligence, or for anything else that cannot
            lawfully be limited.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-fg">12. Copyright complaints</h2>
          <p className="mt-3">
            If you believe something on this site infringes your copyright,{" "}
            {contact ? (
              <>
                write to{" "}
                <a href={`mailto:${contact}`} className="text-accent-soft underline">
                  {contact}
                </a>
              </>
            ) : (
              "write to us"
            )}{" "}
            with the work concerned, where on the site it appears, your contact details, and a
            statement that you are the owner or authorized to act for them. We respond to properly
            made notices.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-fg">13. Privacy</h2>
          <p className="mt-3">
            What we collect, why, and how long we keep it is set out in the{" "}
            <Link href="/privacy" className="text-accent-soft underline">
              privacy notice
            </Link>
            , which forms part of this agreement.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-fg">14. Governing law and disputes</h2>
          {jurisdiction ? (
            <>
              <p className="mt-3">
                This agreement is governed by the laws of {jurisdiction}, without regard to its
                conflict-of-laws rules. Any claim arising from it goes to the courts located in{" "}
                {jurisdiction}, and both of us consent to that venue.
              </p>
              <p className="mt-3">
                Before filing anything, email us and give us 30 days to resolve it. Nothing here
                stops either of us asking a court to stop ongoing infringement immediately.
              </p>
            </>
          ) : (
            <p className="mt-3 text-warn">
              Not configured. Set LEGAL_JURISDICTION so this section names the law and courts that
              govern this agreement.
            </p>
          )}
        </section>

        <section>
          <h2 className="text-lg font-semibold text-fg">15. The rest</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5">
            <li>
              These terms may change. The version in force for your purchase is the one published on
              the date of that purchase, recorded against your order, together with the license text
              included in your delivery email.
            </li>
            <li>If any part of this is unenforceable, the rest still stands.</li>
            <li>Not enforcing something once does not mean giving it up.</li>
            <li>
              You may not transfer your license or this agreement. We may transfer it if the store
              changes hands.
            </li>
            <li>
              These terms and the license text in your delivery email are the whole agreement about
              your purchase, and replace anything said elsewhere.
            </li>
          </ul>
        </section>
      </div>

      {/* <p className="mt-12 rounded-card border border-line bg-surface-2 p-4 text-xs leading-relaxed text-fg-dim">
        Written for a solo producer store and drafted to be enforceable, but it is not legal advice
        and no lawyer has reviewed it for you. Have one check it against the law where you live —
        especially sections 7, 9, 11 and 14 — before you rely on it.
      </p> */}
    </div>
  );
}
