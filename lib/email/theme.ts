import { absoluteUrl } from "@/lib/config/env";
import { getSocialLinks, siteConfig } from "@/lib/config/site";

/**
 * The site palette, translated for email.
 *
 * Mail clients invert dark layouts unpredictably, so these templates stay light
 * and carry the identity in the black masthead, the mono type and the green
 * accent instead. The accent is the site green taken down a step — the same hue,
 * darker — because the screen green is glaring on paper white. It is only ever
 * used behind black text; white on it is unreadable. Links use a darker green
 * again, which is what it takes to stay readable as small text on white.
 */
export const emailTheme = {
  ink: "#000000",
  paper: "#ffffff",
  accent: "#00cc55",
  accentInk: "#0a6b38",
  text: "#16211b",
  muted: "#5c6b62",
  faint: "#8b968f",
  line: "#e3e9e5",
} as const;

const MONO = "ui-monospace,SFMono-Regular,'SF Mono',Menlo,Consolas,monospace";
const SANS = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

export const emailFonts = { mono: MONO, sans: SANS } as const;

export function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** The site's primary button: accent green behind black mono text. */
export function emailButton(href: string, label: string) {
  return `<a href="${href}" style="display:inline-block;background:${emailTheme.accent};color:${emailTheme.ink};text-decoration:none;font-family:${MONO};font-size:13px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;padding:14px 26px;border:1px solid ${emailTheme.ink}">${escapeHtml(
    label
  )}</a>`;
}

export function emailLink(href: string, label: string) {
  return `<a href="${href}" style="color:${emailTheme.accentInk};text-decoration:underline">${escapeHtml(
    label
  )}</a>`;
}

/** Links to a page on this site, shown as its bare address. */
export function emailPageLink(path: string) {
  const href = absoluteUrl(path);
  return emailLink(href, href.replace(/^https?:\/\//, "").replace(/\/$/, ""));
}

/** Small uppercase mono label, the same device the site uses for headings. */
export function emailLabel(text: string) {
  return `<div style="font-family:${MONO};font-size:11px;letter-spacing:0.16em;text-transform:uppercase;color:${emailTheme.muted}">${escapeHtml(
    text
  )}</div>`;
}

/**
 * Store address and every configured social account, as text links.
 *
 * Text rather than the icon buttons the site uses: most clients block remote
 * images by default, and an email whose only route back is a blocked image is no
 * route at all.
 */
function emailFooterLinks() {
  const socials = getSocialLinks()
    .map((link) => emailLink(link.href, link.label))
    .join(`<span style="color:${emailTheme.faint}"> · </span>`);

  return `
                <div style="margin-top:14px;font-family:${MONO};font-size:11px;letter-spacing:0.06em">${emailPageLink(
                  "/"
                )}</div>
                ${socials ? `<div style="margin-top:6px">${socials}</div>` : ""}`;
}

type ShellInput = {
  title: string;
  intro?: string;
  body: string;
  footer: string;
};

/**
 * Wraps content in the masthead-and-card layout every email shares. Tables and
 * inline styles throughout, because that is all Outlook and Gmail agree on.
 */
export function emailShell({ title, intro, body, footer }: ShellInput) {
  return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <meta name="color-scheme" content="light only" />
    <meta name="supported-color-schemes" content="light only" />
    <title>${escapeHtml(title)}</title>
  </head>
  <body style="margin:0;padding:0;background:#f4f6f5;font-family:${SANS};color:${emailTheme.text}">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f6f5">
      <tr>
        <td align="center" style="padding:24px 12px">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:${emailTheme.paper};border:1px solid ${emailTheme.line}">
            <tr>
              <td style="background:${emailTheme.ink};padding:18px 24px">
                <span style="font-family:${MONO};font-size:13px;font-weight:700;letter-spacing:0.28em;text-transform:uppercase;color:${emailTheme.accent}">${escapeHtml(
                  siteConfig.name
                )}</span>
              </td>
            </tr>
            <tr>
              <td style="height:3px;background:${emailTheme.accent};font-size:0;line-height:0">&nbsp;</td>
            </tr>
            <tr>
              <td style="padding:28px 24px">
                <h1 style="margin:0;font-family:${MONO};font-size:20px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:${emailTheme.ink}">${escapeHtml(
                  title
                )}</h1>
                ${
                  intro
                    ? `<p style="margin:10px 0 0;font-size:15px;line-height:1.6;color:${emailTheme.muted}">${intro}</p>`
                    : ""
                }
                ${body}
              </td>
            </tr>
            <tr>
              <td style="border-top:1px solid ${emailTheme.line};padding:20px 24px;font-size:11px;line-height:1.7;color:${emailTheme.faint}">
                ${footer}
                ${emailFooterLinks()}
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}
