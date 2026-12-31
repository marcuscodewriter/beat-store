import { ImageResponse } from "next/og";
import { getBeatBySlug } from "@/lib/beats/queries";
import { siteConfig } from "@/lib/config/site";
import { formatPrice } from "@/lib/utils";

export const alt = "Beat artwork and pricing";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/**
 * Rendered so a shared beat link unfurls with its artwork on Instagram, TikTok,
 * Discord, X and iMessage instead of showing a bare URL.
 */
export default async function OpengraphImage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const beat = await getBeatBySlug(slug).catch(() => null);

  const title = beat?.title ?? siteConfig.name;
  const meta = [beat?.bpm ? `${beat.bpm} BPM` : null, beat?.musicalKey]
    .filter(Boolean)
    .join("  ·  ");
  const price =
    beat && beat.priceFromCents !== null && !beat.isSoldExclusive
      ? `From ${formatPrice(beat.priceFromCents)}`
      : beat?.isSoldExclusive
        ? "Exclusive sold"
        : null;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          background: "#000000",
          color: "#dcf5e4",
          position: "relative",
        }}
      >
        {/* Extra stops keep Satori's radial gradients from banding into a hard disc. */}
        <div
          style={{
            position: "absolute",
            top: -300,
            left: -240,
            width: 880,
            height: 880,
            borderRadius: 9999,
            background:
              "radial-gradient(circle, rgba(0,255,106,0.22) 0%, rgba(0,255,106,0.09) 38%, rgba(0,255,106,0.02) 62%, rgba(0,255,106,0) 78%)",
          }}
        />
        <div
          style={{
            position: "absolute",
            bottom: -340,
            right: -200,
            width: 820,
            height: 820,
            borderRadius: 9999,
            background:
              "radial-gradient(circle, rgba(124,59,255,0.26) 0%, rgba(124,59,255,0.11) 38%, rgba(124,59,255,0.03) 62%, rgba(124,59,255,0) 78%)",
          }}
        />

        <div
          style={{
            display: "flex",
            flex: 1,
            alignItems: "center",
            gap: 56,
            padding: 72,
          }}
        >
          {beat?.coverUrl ? (
            <img
              src={beat.coverUrl}
              alt=""
              width={380}
              height={380}
              style={{
                width: 380,
                height: 380,
                objectFit: "cover",
                border: "1px solid rgba(0,255,106,0.35)",
              }}
            />
          ) : null}

          <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 14,
                fontSize: 22,
                letterSpacing: 10,
                textTransform: "uppercase",
                color: "#6dffab",
              }}
            >
              <div style={{ width: 12, height: 12, background: "#00ff6a" }} />
              {siteConfig.name}
            </div>

            <div
              style={{
                marginTop: 20,
                fontSize: beat && beat.title.length > 26 ? 62 : 78,
                fontWeight: 700,
                lineHeight: 1.05,
                textTransform: "uppercase",
              }}
            >
              {title}
            </div>

            {meta ? (
              <div style={{ marginTop: 22, fontSize: 28, color: "#8dab97", letterSpacing: 3 }}>
                {meta}
              </div>
            ) : null}

            {price ? (
              <div
                style={{
                  marginTop: 34,
                  alignSelf: "flex-start",
                  padding: "12px 26px",
                  fontSize: 28,
                  background: "rgba(0,255,106,0.12)",
                  border: "1px solid rgba(0,255,106,0.5)",
                  color: "#6dffab",
                }}
              >
                {price}
              </div>
            ) : null}
          </div>
        </div>
      </div>
    ),
    size
  );
}
