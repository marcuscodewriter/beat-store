import { Resend } from "resend";
import { absoluteUrl, optionalEnv, requireEnv } from "@/lib/config/env";
import { siteConfig } from "@/lib/config/site";
import {
  emailButton,
  emailFonts,
  emailLabel,
  emailPageLink,
  emailShell,
  emailTheme,
  escapeHtml,
} from "@/lib/email/theme";
import { formatPrice } from "@/lib/utils";

export type DeliveryEmailInput = {
  to: string;
  customerName: string | null;
  orderNumber: string;
  amountCents: number;
  currency: string;
  downloadUrl: string;
  expiresAt: string;
  items: Array<{
    beatTitle: string;
    licenseName: string;
    licenseTerms: string | null;
    fileCount: number;
  }>;
};

export function renderDeliveryHtml(input: DeliveryEmailInput, replyTo?: string) {
  const expires = new Date(input.expiresAt).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });

  const items = input.items
    .map(
      (item) => `
        <tr>
          <td style="padding:12px 0;border-bottom:1px solid ${emailTheme.line}">
            <div style="font-family:${emailFonts.mono};font-size:14px;font-weight:700;color:${
              emailTheme.ink
            }">${escapeHtml(item.beatTitle)}</div>
            <div style="font-size:12px;color:${emailTheme.muted};margin-top:3px">${escapeHtml(
              item.licenseName
            )} · ${item.fileCount} file${item.fileCount === 1 ? "" : "s"}</div>
          </td>
        </tr>`
    )
    .join("");

  const terms = input.items
    .filter((item) => item.licenseTerms)
    .map(
      (item) => `
        <div style="margin-top:16px">
          <div style="font-size:12px;font-weight:700;color:${emailTheme.ink}">${escapeHtml(
            item.licenseName
          )} — ${escapeHtml(item.beatTitle)}</div>
          <pre style="white-space:pre-wrap;font-family:inherit;font-size:12px;line-height:1.6;color:${
            emailTheme.muted
          };margin:6px 0 0">${escapeHtml(item.licenseTerms ?? "")}</pre>
        </div>`
    )
    .join("");

  const body = `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:22px 0 0">${items}</table>

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:0 0 24px">
      <tr>
        <td style="padding:12px 0;font-size:13px;color:${emailTheme.muted}">Order ${escapeHtml(
          input.orderNumber
        )}</td>
        <td style="padding:12px 0;font-size:16px;font-weight:700;color:${
          emailTheme.ink
        };text-align:right">${formatPrice(input.amountCents, input.currency)}</td>
      </tr>
    </table>

    ${emailButton(input.downloadUrl, "Download your files")}

    <p style="font-size:12px;color:${
      emailTheme.faint
    };line-height:1.7;margin:16px 0 0">This link works until ${escapeHtml(
      expires
    )    }. Lost it? Get a new one at ${emailPageLink("/orders/lookup")}.</p>

    <div style="border-top:1px solid ${emailTheme.line};margin:26px 0 0;padding-top:20px">
      ${emailLabel("Your license")}
      ${
        terms ||
        `<p style="font-size:12px;color:${emailTheme.muted};margin:8px 0 0">See the licensing page for terms.</p>`
      }
    </div>`;

  /*
   * Only promise a reply when a reply-to mailbox is configured. Without one,
   * answers would go back to the sending address, which nobody reads.
   */
  const footer = `Credit the producer as &ldquo;prod. by ${escapeHtml(siteConfig.name)}&rdquo;. ${
    replyTo
      ? "Reply to this email if anything is wrong with your order."
      : "Keep this email for your records."
  }`;

  return emailShell({
    title: "Your files are ready",
    intro: `${
      input.customerName ? `${escapeHtml(input.customerName)}, thanks` : "Thanks"
    } for the order. Everything you bought is behind the button below.`,
    body,
    footer,
  });
}

function renderText(input: DeliveryEmailInput) {
  const lines = [
    `Your files are ready`,
    ``,
    ...input.items.map(
      (item) => `- ${item.beatTitle} (${item.licenseName}, ${item.fileCount} files)`
    ),
    ``,
    `Order ${input.orderNumber} — ${formatPrice(input.amountCents, input.currency)}`,
    ``,
    `Download: ${input.downloadUrl}`,
    `Link valid until ${new Date(input.expiresAt).toUTCString()}`,
    ``,
    `Lost the link? Request a new one at ${absoluteUrl("/orders/lookup")}`,
  ];
  return lines.join("\n");
}

/**
 * Sends the delivery email. Returns false when email is not configured so
 * fulfilment can still complete and the admin can resend later.
 */
export async function sendDeliveryEmail(input: DeliveryEmailInput): Promise<boolean> {
  if (!optionalEnv("RESEND_API_KEY") || !optionalEnv("EMAIL_FROM")) {
    console.warn("Delivery email skipped: RESEND_API_KEY or EMAIL_FROM is not set.");
    return false;
  }

  const resend = new Resend(requireEnv("RESEND_API_KEY"));
  const replyTo = optionalEnv("EMAIL_REPLY_TO");

  const { error } = await resend.emails.send({
    from: requireEnv("EMAIL_FROM"),
    to: input.to,
    subject: `Beatz order ${input.orderNumber}`,
    html: renderDeliveryHtml(input, replyTo),
    text: renderText(input),
    ...(replyTo ? { replyTo } : {}),
  });

  if (error) {
    throw new Error(`Resend rejected the delivery email: ${error.message}`);
  }

  return true;
}
