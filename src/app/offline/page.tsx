import type { Metadata } from "next";
import Link from "next/link";
import { WifiOff } from "lucide-react";
import { OnlineRetry } from "@/lib/ui/OnlineRetry";

import "@/features/static/static.css";
import { colors } from "@/design-system";

export const metadata: Metadata = {
  title: "Offline",
  description: "You are offline. Content will return when you reconnect.",
};

export default function OfflinePage() {
  return (
    <div id="main" tabIndex={-1} className="stc-root" style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", minHeight: "100dvh", padding: "64px 24px", textAlign: "center" }}>
      <OnlineRetry />
      <div style={{ marginTop: 32, display: "flex", flexDirection: "column", alignItems: "center", gap: 12 }}>
        <span style={{ display: "flex", width: 48, height: 48, alignItems: "center", justifyContent: "center", borderRadius: 999, background: colors.surface, border: "1px solid rgba(255,255,255,.08)", color: "rgba(255,255,255,.48)" }}>
          <WifiOff size={20} strokeWidth={1.75} aria-hidden="true" />
        </span>
        <h1 style={{ margin: 0, fontSize: 20, fontWeight: 700, color: colors.ink, letterSpacing: "-0.02em" }}>You are offline</h1>
        <p style={{ margin: 0, maxWidth: 320, fontSize: 15, lineHeight: 1.6, color: "rgba(255,255,255,.72)" }}>
          Videos need a connection. Check your network and your feed will continue where you left off.
        </p>
      </div>
      <div style={{ marginTop: 32, display: "flex", flexDirection: "column", gap: 12, width: "100%", maxWidth: 448 }}>
        <Link href="/feed" className="stc-btn stc-btn--accent" style={{ width: "100%" }}>
          Try again
        </Link>
        <Link href="/" className="stc-btn" style={{ width: "100%", background: colors.surface, color: colors.ink, border: "1px solid rgba(255,255,255,.08)" }}>
          Go home
        </Link>
      </div>
      <p style={{ marginTop: 40, fontSize: 11, color: "rgba(255,255,255,.48)" }}>Likes, saves and comments need a connection - anything you tried offline will need to be retried once you are back.</p>
    </div>
  );
}
