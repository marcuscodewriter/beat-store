import { ImageResponse } from "next/og";
import { siteConfig } from "@/lib/config/site";

export const alt = `${siteConfig.name} — ${siteConfig.tagline}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Fallback unfurl card for every page that does not generate its own. */
export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: 90,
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
            right: -220,
            width: 900,
            height: 900,
            borderRadius: 9999,
            background:
              "radial-gradient(circle, rgba(0,255,106,0.22) 0%, rgba(0,255,106,0.09) 38%, rgba(0,255,106,0.02) 62%, rgba(0,255,106,0) 78%)",
          }}
        />
        <div
          style={{
            position: "absolute",
            bottom: -360,
            left: -260,
            width: 860,
            height: 860,
            borderRadius: 9999,
            background:
              "radial-gradient(circle, rgba(124,59,255,0.24) 0%, rgba(124,59,255,0.10) 38%, rgba(124,59,255,0.03) 62%, rgba(124,59,255,0) 78%)",
          }}
        />

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 18,
            fontSize: 24,
            letterSpacing: 12,
            textTransform: "uppercase",
            color: "#6dffab",
          }}
        >
          <div style={{ width: 14, height: 14, background: "#00ff6a" }} />
          {siteConfig.name}
        </div>
        <div
          style={{
            marginTop: 28,
            fontSize: 82,
            fontWeight: 700,
            letterSpacing: -1,
            lineHeight: 1.05,
            maxWidth: 900,
            textTransform: "uppercase",
          }}
        >
          {siteConfig.tagline}
        </div>
        <div style={{ marginTop: 30, fontSize: 28, color: "#8dab97", maxWidth: 820 }}>
          Find your sound, take the license, files in your inbox.
        </div>

        <div
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom: 0,
            height: 6,
            background: "linear-gradient(90deg, #00ff6a, #7c3bff)",
          }}
        />
      </div>
    ),
    size
  );
}
