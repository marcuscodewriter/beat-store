/**
 * Environment access helpers.
 *
 * Values are read lazily so a missing secret surfaces as a clear error at the
 * moment it is needed rather than crashing the whole build.
 */

export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `Missing required environment variable ${name}. Copy .env.example to .env.local and fill it in.`
    );
  }
  return value;
}

export function optionalEnv(name: string): string | undefined {
  const value = process.env[name];
  return value && value.trim() !== "" ? value.trim() : undefined;
}

function numberEnv(name: string, fallback: number): number {
  const raw = optionalEnv(name);
  if (!raw) return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

/**
 * The origin every emailed link, canonical URL and payment redirect is built
 * from.
 *
 * Getting this wrong in production is expensive and silent: a buyer receives a
 * download link pointing at somebody else's host, and nothing in the app
 * notices. So there is no guessing outside development — set
 * NEXT_PUBLIC_SITE_URL, or deploy somewhere that provides its own host.
 */
export function getSiteUrl(): string {
  const explicit = optionalEnv("NEXT_PUBLIC_SITE_URL");
  if (explicit) return explicit.replace(/\/$/, "");

  // Vercel exposes the deployment host but not a full origin.
  const vercel = optionalEnv("VERCEL_PROJECT_PRODUCTION_URL") ?? optionalEnv("VERCEL_URL");
  if (vercel) return `https://${vercel.replace(/\/$/, "")}`;

  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "NEXT_PUBLIC_SITE_URL is not set. Every download link and payment redirect is built from it, so it has to be the real public origin, e.g. https://m3beatz.com"
    );
  }

  // Local development, optionally through a tunnel for webhook testing.
  const tunnel = optionalEnv("DEV_TUNNEL_HOST");
  return tunnel ? `https://${tunnel.replace(/^https?:\/\//, "").replace(/\/$/, "")}` : "http://localhost:3000";
}

export function absoluteUrl(path: string): string {
  return `${getSiteUrl()}${path.startsWith("/") ? path : `/${path}`}`;
}

export const downloadConfig = {
  get ttlHours() {
    return numberEnv("DOWNLOAD_LINK_TTL_HOURS", 168);
  },
  get maxUses() {
    return numberEnv("DOWNLOAD_MAX_USES", 25);
  },
};

/** Payment providers are only offered when their credentials are configured. */
export const paymentAvailability = {
  get stripe() {
    return Boolean(optionalEnv("STRIPE_SECRET_KEY"));
  },
  get paypal() {
    return Boolean(optionalEnv("PAYPAL_CLIENT_ID") && optionalEnv("PAYPAL_CLIENT_SECRET"));
  },
};
