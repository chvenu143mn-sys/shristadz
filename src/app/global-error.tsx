"use client";

import Link from "next/link";
import { useEffect } from "react";
import { colors } from "@/design-system/colors";
import { radius } from "@/design-system/spacing";

const INK = colors.ink;
const INK_2 = colors.ink3;
const SURFACE = colors.surface;
const LINE = colors.line;
const ACCENT = colors.accentCta;
const RMD = Number.parseFloat(radius.rmd);

/**
 * Last-resort boundary: this replaces the root layout, so it renders its own
 * document and cannot rely on app CSS or providers being mounted.
 */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("[global-error] root layout failed", error);
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100dvh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: colors.bg,
          color: INK,
          fontFamily:
            "var(--font-geist-sans), ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
          padding: 24,
          textAlign: "center",
        }}
      >
        <main style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12, maxWidth: 340 }}>
          <p style={{ margin: 0, fontSize: 48, lineHeight: 1, fontWeight: 800, letterSpacing: "-0.02em", color: INK }}>
            500
          </p>
          <h1 style={{ margin: 0, fontSize: 20, fontWeight: 700 }}>Getnayi couldn&apos;t start</h1>
          <p style={{ margin: 0, fontSize: 14, lineHeight: "20px", color: INK_2 }}>
            Something failed before the app could render. Reloading usually fixes it.
          </p>
          <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
            <button
              type="button"
              onClick={() => {
                reset();
              }}
              style={{
                border: 0,
                borderRadius: RMD,
                padding: "10px 18px",
                background: ACCENT,
                color: colors.accentInk,
                fontSize: 14,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Try again
            </button>
            <Link
              href="/"
              style={{
                borderRadius: RMD,
                border: `1px solid ${LINE}`,
                padding: "10px 18px",
                background: SURFACE,
                color: INK,
                fontSize: 14,
                fontWeight: 600,
                textDecoration: "none",
              }}
            >
              Go home
            </Link>
          </div>
        </main>
      </body>
    </html>
  );
}
