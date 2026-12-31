import { renderDeliveryHtml } from "@/lib/email/delivery";
import { renderRecoveryHtml } from "@/lib/email/recovery";

/**
 * Renders the transactional emails in the browser so their styling can be
 * checked without sending anything. Development only.
 *
 * `/api/dev/email-preview` for the delivery email, `?template=recovery` for the
 * download-link email, `?replyTo=1` to see the reply-to wording.
 */
export async function GET(request: Request) {
  if (process.env.NODE_ENV !== "development") {
    return new Response("Not found", { status: 404 });
  }

  const params = new URL(request.url).searchParams;

  const html =
    params.get("template") === "recovery"
      ? renderRecoveryHtml({
          to: "buyer@example.com",
          orders: [
            {
              orderNumber: "MB-1042",
              titles: ["Night Shift", "Cold Static"],
              downloadUrl: "https://example.com/download/preview",
              expiresAt: new Date(Date.now() + 6 * 86_400_000).toISOString(),
            },
          ],
        })
      : renderDeliveryHtml(
          {
            to: "buyer@example.com",
            customerName: "Alex",
            orderNumber: "MB-1042",
            amountCents: 36_600,
            currency: "USD",
            downloadUrl: "https://example.com/download/preview",
            expiresAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
            items: [
              {
                beatTitle: "Night Shift",
                licenseName: "Lease",
                licenseTerms:
                  "Non-exclusive. Unlimited streams and sales. Producer keeps 33% of royalties.",
                fileCount: 3,
              },
              {
                beatTitle: "Cold Static",
                licenseName: "Exclusive",
                licenseTerms:
                  "Taken off the store. Producer keeps 33% of royalties. All stems included.",
                fileCount: 12,
              },
            ],
          },
          params.get("replyTo") ? "hello@example.com" : undefined
        );

  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } });
}
