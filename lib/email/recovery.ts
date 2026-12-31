import { Resend } from "resend";
import { absoluteUrl, optionalEnv, requireEnv } from "@/lib/config/env";
import {
  emailButton,
  emailFonts,
  emailPageLink,
  emailShell,
  emailTheme,
  escapeHtml,
} from "@/lib/email/theme";

export type RecoveryEmailInput = {
  to: string;
  orders: Array<{
    orderNumber: string;
    titles: string[];
    downloadUrl: string;
    expiresAt: string;
  }>;
};

export function renderRecoveryHtml(input: RecoveryEmailInput) {
  const blocks = input.orders
    .map(
      (order) => `
      <div style="border:1px solid ${emailTheme.line};padding:16px;margin-top:14px">
        <div style="font-family:${emailFonts.mono};font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:${
          emailTheme.muted
        }">Order ${escapeHtml(order.orderNumber)}</div>
        <div style="font-family:${emailFonts.mono};font-size:14px;font-weight:700;color:${
          emailTheme.ink
        };margin-top:5px">${escapeHtml(order.titles.join(", "))}</div>
        <div style="margin-top:14px">${emailButton(order.downloadUrl, "Download")}</div>
        <div style="font-size:11px;color:${emailTheme.faint};margin-top:12px">Valid until ${new Date(
          order.expiresAt
        ).toLocaleDateString("en-US", {
          month: "long",
          day: "numeric",
          year: "numeric",
        })}</div>
      </div>`
    )
    .join("");

  return emailShell({
    title: "Your download links",
    intro: "Fresh links for every order on this address.",
    body: blocks,
    footer: `Somebody asked for the downloads on this address at ${emailPageLink(
      "/orders/lookup"
    )}. If that was not you, no action is needed.`,
  });
}

function renderText(input: RecoveryEmailInput) {
  return [
    "Here are your download links:",
    "",
    ...input.orders.flatMap((order) => [
      `${order.orderNumber} — ${order.titles.join(", ")}`,
      order.downloadUrl,
      "",
    ]),
    `Store: ${absoluteUrl("/")}`,
  ].join("\n");
}

/** Re-sends download links for every paid order on an address. */
export async function sendRecoveryEmail(input: RecoveryEmailInput): Promise<boolean> {
  if (!optionalEnv("RESEND_API_KEY") || !optionalEnv("EMAIL_FROM")) {
    console.warn("Recovery email skipped: RESEND_API_KEY or EMAIL_FROM is not set.");
    return false;
  }

  const resend = new Resend(requireEnv("RESEND_API_KEY"));
  const replyTo = optionalEnv("EMAIL_REPLY_TO");

  const { error } = await resend.emails.send({
    from: requireEnv("EMAIL_FROM"),
    to: input.to,
    subject: `Your beatz download links`,
    html: renderRecoveryHtml(input),
    text: renderText(input),
    ...(replyTo ? { replyTo } : {}),
  });

  if (error) throw new Error(`Resend rejected the recovery email: ${error.message}`);
  return true;
}
