import { ImageResponse } from "next/og";

export const alt = "Getnayi — Discover. Learn. Shop Confidently.";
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
          background: "#000000",
          color: "#FFFFFF",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <div style={{ width: 64, height: 64, borderRadius: 16, background: "#FF6A00" }} />
          <div style={{ fontSize: 72, fontWeight: 700, letterSpacing: -2 }}>Getnayi</div>
        </div>
        <div style={{ display: "flex", fontSize: 44, color: "#D7D9DE", marginTop: 48 }}>
          Discover. Learn. Shop Confidently.
        </div>
        <div style={{ display: "flex", fontSize: 28, color: "#8A8F98", marginTop: 20 }}>
          Short-form video product discovery
        </div>
      </div>
    ),
    size
  );
}
