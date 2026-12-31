"use client";

/**
 * Replaces the root layout entirely when the layout itself throws, so it cannot
 * rely on any providers or fonts from it.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 16,
          background: "#000000",
          color: "#dcf5e4",
          fontFamily: "ui-monospace, monospace",
          textAlign: "center",
          padding: 24,
        }}
      >
        <h1 style={{ fontSize: 24, margin: 0, letterSpacing: 4, textTransform: "uppercase" }}>
          Signal lost
        </h1>
        <p style={{ color: "#8dab97", fontSize: 14, margin: 0, maxWidth: 420, lineHeight: 1.6 }}>
          The site failed to start rendering. Reload the page, and if it keeps happening come back
          in a few minutes.
        </p>
        {error.digest ? (
          <p style={{ color: "#587265", fontSize: 12, margin: 0 }}>Reference {error.digest}</p>
        ) : null}
        <button
          onClick={reset}
          style={{
            marginTop: 8,
            border: "1px solid rgba(0,255,106,0.5)",
            padding: "10px 22px",
            background: "rgba(0,255,106,0.1)",
            color: "#00ff6a",
            fontSize: 12,
            letterSpacing: 3,
            textTransform: "uppercase",
            fontFamily: "inherit",
            cursor: "pointer",
          }}
        >
          Reload
        </button>
      </body>
    </html>
  );
}
