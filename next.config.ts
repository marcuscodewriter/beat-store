import type { NextConfig } from "next";

function supabaseImagePattern() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) return [];
  try {
    const { protocol, hostname } = new URL(url);
    return [
      {
        protocol: protocol.replace(":", "") as "http" | "https",
        hostname,
        pathname: "/storage/v1/object/public/**",
      },
    ];
  } catch {
    return [];
  }
}

/**
 * Hosts allowed to load dev-only assets (HMR, fonts). Needed when the dev
 * server is reached through a tunnel for PayPal webhook testing, since the
 * request arrives with the tunnel's hostname rather than localhost.
 *
 * Set DEV_TUNNEL_HOST to your current tunnel host, without a scheme:
 *   DEV_TUNNEL_HOST=m3beatz.com
 *
 * Development only; it has no effect on a production build.
 */
function devTunnelOrigins() {
  const host = process.env.DEV_TUNNEL_HOST?.trim().replace(/^https?:\/\//, "");
  return ["*.ngrok-free.app", "*.ngrok-free.dev", "*.ngrok.io", ...(host ? [host] : [])];
}

/**
 * Content Security Policy.
 *
 * The store never embeds a payment provider — checkout is a redirect to a
 * hosted page — so nothing third-party needs to run here and the policy can
 * stay tight. Supabase is allowed explicitly because artwork, previews and the
 * auth/realtime calls all come from that host.
 *
 * `unsafe-inline` on scripts is the one concession: Next.js inlines its
 * hydration bootstrap, and nonces would mean giving up static rendering on
 * every page. Styles need it for the same reason.
 */
function contentSecurityPolicy() {
  const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "") ?? "";
  const supabaseWs = supabase.replace(/^https/, "wss");

  return [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    `img-src 'self' data: blob: ${supabase}`,
    `media-src 'self' blob: ${supabase}`,
    "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self' data:",
    `connect-src 'self' ${supabase} ${supabaseWs}`,
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "upgrade-insecure-requests",
  ]
    .filter(Boolean)
    .join("; ");
}

const nextConfig: NextConfig = {
  typedRoutes: true,
  allowedDevOrigins: devTunnelOrigins(),
  // The version of Next.js in use is not something visitors need to know.
  poweredByHeader: false,
  async headers() {
    // Dev needs websockets to localhost and eval for fast refresh, which a
    // production-grade policy would block.
    if (process.env.NODE_ENV !== "production") return [];

    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: contentSecurityPolicy() },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), payment=(), interest-cohort=()",
          },
        ],
      },
    ];
  },
  // Pin the workspace root; a stray lockfile in the parent directory otherwise
  // makes Turbopack guess wrong.
  turbopack: {
    root: import.meta.dirname,
  },
  images: {
    remotePatterns: supabaseImagePattern(),
  },
  experimental: {
    serverActions: {
      // Metadata-only payloads; audio/artwork uploads go browser-direct to
      // Supabase Storage because Server Actions cap bodies at 1MB.
      bodySizeLimit: "2mb",
    },
  },
};

export default nextConfig;
