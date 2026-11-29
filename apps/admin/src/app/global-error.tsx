"use client";

import { useEffect } from "react";
import { reportAdminError } from "@/lib/admin-telemetry";

/**
 * Last-resort boundary: replaces the ROOT layout, so it owns <html>/<body> and
 * cannot rely on Tailwind (the stylesheet may be the thing that failed). Styles
 * are inline and use the locked palette only.
 */
export default function AdminGlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    reportAdminError(error, "app", "render");
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100dvh",
          background: "#000000",
          color: "#FFFFFF",
          fontFamily:
            "ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 24,
        }}
      >
        <main style={{ maxWidth: 420, textAlign: "center" }}>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700 }}>Getnayi Admin could not start</h1>
          <p style={{ margin: "10px 0 0", fontSize: 14, lineHeight: 1.5, color: "rgba(255,255,255,0.70)" }}>
            The panel hit an error while loading. Your session and data are unchanged.
            {error.digest ? (
              <span style={{ display: "block", marginTop: 6, color: "rgba(255,255,255,0.45)" }}>
                Reference: {error.digest}
              </span>
            ) : null}
          </p>
          <div style={{ display: "flex", gap: 10, justifyContent: "center", marginTop: 20, flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={reset}
              style={{
                height: 40,
                padding: "0 18px",
                borderRadius: 999,
                border: 0,
                background: "#E8491D",
                color: "#0A0A0B",
                fontSize: 14,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Try again
            </button>
            <a
              href="/login"
              style={{
                height: 40,
                padding: "0 18px",
                borderRadius: 999,
                border: "1px solid rgba(255,255,255,0.18)",
                background: "#060607",
                color: "#FFFFFF",
                fontSize: 14,
                fontWeight: 600,
                display: "inline-flex",
                alignItems: "center",
                textDecoration: "none",
              }}
            >
              Sign in again
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
