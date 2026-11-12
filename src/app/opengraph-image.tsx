import { ImageResponse } from "next/og";
import { colors } from "@/design-system";

export const alt = "Getnayi  -  Discover. Learn. Shop Confidently.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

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
          padding: "96px",
          background: colors.bg,
          color: colors.ink,
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <div style={{ width: 64, height: 64, borderRadius: 16, background: colors.accent }} />
          <div style={{ fontSize: 72, fontWeight: 700, letterSpacing: "-0.02em" }}>Getnayi</div>
        </div>
        <div style={{ display: "flex", fontSize: 44, color: colors.verified, marginTop: 48 }}>
          Discover. Learn. Shop Confidently.
        </div>
        <div style={{ display: "flex", fontSize: 28, color: colors.ink3, marginTop: 20 }}>
          Short-form video product discovery
        </div>
      </div>
    ),
    size
  );
}
