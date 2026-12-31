import type { Metadata, Viewport } from "next";
import { Geist, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { getSiteUrl } from "@/lib/config/env";
import { siteConfig } from "@/lib/config/site";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });

// Carries both headings and code: the terminal look comes from one typeface
// used at wide tracking rather than from a display face on top of a mono one.
const terminal = JetBrains_Mono({
  variable: "--font-mono-terminal",
  subsets: ["latin"],
  weight: ["400", "500", "700"],
});

export const metadata: Metadata = {
  metadataBase: new URL(getSiteUrl()),
  title: {
    default: `${siteConfig.name} — ${siteConfig.tagline}`,
    template: `%s — ${siteConfig.name}`,
  },
  description: siteConfig.description,
  openGraph: {
    type: "website",
    siteName: siteConfig.name,
    title: `${siteConfig.name} — ${siteConfig.tagline}`,
    description: siteConfig.description,
  },
  twitter: { card: "summary_large_image" },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: "#000000",
  width: "device-width",
  // Pinned at 1 so the page can never load zoomed or drift sideways on a phone.
  // Form controls are 16px on small screens as well, which is what actually
  // stops iOS zooming on focus — Safari ignores maximumScale in some versions.
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // The font variables must land on <html>: the theme's --font-* tokens are
    // declared on :root, and a var() there cannot see a value defined on <body>.
    <html lang="en" className={`${geistSans.variable} ${terminal.variable}`}>
      <body className="min-h-screen">{children}</body>
    </html>
  );
}
