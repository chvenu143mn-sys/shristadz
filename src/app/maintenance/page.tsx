import type { Metadata } from "next";
import { Wrench } from "lucide-react";

import { MaintenanceActionLink } from "./MaintenanceActionLink";
import "@/features/static/static.css";
import { colors } from "@/design-system";
import { getMaintenanceMessage } from "@/lib/maintenance-message";

// The middleware rewrites live traffic here while maintenance mode is on. A
// static page would freeze the operator's message at build time, so this must
// be rendered per request.
export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "Under maintenance",
  description: "Getnayi is temporarily unavailable for maintenance. Please try again shortly.",
  robots: { index: false, follow: false },
};

export default async function MaintenancePage() {
  const message = await getMaintenanceMessage();

  return (
    <div className="stc-root" style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", minHeight: "100dvh", padding: "64px 24px calc(64px + env(safe-area-inset-bottom))", textAlign: "center" }}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12 }}>
        <span style={{ display: "flex", width: 48, height: 48, alignItems: "center", justifyContent: "center", borderRadius: 999, background: colors.surface, border: "1px solid rgba(255,255,255,.08)", color: "rgba(255,255,255,.48)" }}>
          <Wrench size={20} strokeWidth={1.75} aria-hidden="true" />
        </span>
        <h1 style={{ margin: 0, fontSize: 20, fontWeight: 700, color: colors.ink, letterSpacing: "-0.02em" }}>Getnayi is under maintenance</h1>
        <p style={{ margin: 0, maxWidth: 320, fontSize: 15, lineHeight: 1.6, color: "rgba(255,255,255,.72)" }}>
          {message}
        </p>
      </div>
      <div style={{ marginTop: 32, display: "flex", flexDirection: "column", gap: 12, width: "100%", maxWidth: 448 }}>
        <MaintenanceActionLink href="/feed" className="stc-btn stc-btn--accent" style={{ width: "100%" }}>
          Try again
        </MaintenanceActionLink>
        <MaintenanceActionLink href="/" className="stc-btn" style={{ width: "100%", background: colors.surface, color: colors.ink, border: "1px solid rgba(255,255,255,.08)" }}>
          Go home
        </MaintenanceActionLink>
      </div>
      <p style={{ marginTop: 40, fontSize: 11, color: "rgba(255,255,255,.48)" }}>If this persists, contact support@getnayi.com.</p>
    </div>
  );
}
