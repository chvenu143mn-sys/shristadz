"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useBack } from "@/hooks/useBack";
import { Upload, BarChart3, Settings, FileText, Clock, ChevronRight, Activity, ChevronLeft, Lock } from "lucide-react";
import { useToast } from "@/lib/ui/Toast";
import { Avatar } from "@/lib/ui/Avatar";
import { WorkspaceAnalytics } from "./WorkspaceAnalytics";
import { WorkspaceAnalyticsV2 } from "./WorkspaceAnalyticsV2";
import { Entitlements } from "@/lib/entitlements/types";
import { colors as C, radius as R } from "@/design-system";
import { showFreeUpsell } from "./workspace-upsell";
import "@/features/auth/auth.css";
import "./workspace.css";

type CreatorWorkspaceClientProps = {
  user: {
    id: string;
    username: string;
    name: string | null;
    image: string | null;
    role: string;
  };
  entitlements: Entitlements;
  quota: { used: number; limit: number; remaining: number };
  subscription: { plan: string; status: string };
  creatorSetupComplete: boolean;
};

type QuickStat = {
  label: string;
  value: string;
  icon: React.ReactNode;
};

export default function CreatorWorkspaceClient({
  user,
  entitlements,
  quota,
  subscription,
  creatorSetupComplete,
}: CreatorWorkspaceClientProps) {
  const router = useRouter();
  const { toast } = useToast();
  const goBack = useBack("/feed");

  // Design preview: NEXT_PUBLIC_ANALYTICS_PREVIEW=true swaps in the V2
  // analytics layout. The flag is build-time only and never ships in prod.
  const analyticsPreview = process.env.NEXT_PUBLIC_ANALYTICS_PREVIEW === "true";

  const [activeTab, setActiveTab] = useState<"overview" | "analytics">("overview");

  const quickStats: QuickStat[] = [
    {
      label: "Uploads this month",
      value: `${quota.used}/${quota.limit}`,
      icon: <Upload size={16} style={{ color: "var(--au-accent)" }} />,
    },
    {
      label: "Remaining",
      value: `${quota.remaining}`,
      icon: <Clock size={16} style={{ color: "var(--au-ink-2)" }} />,
    },
    {
      label: "Max resolution",
      value: entitlements.maxResolution,
      icon: <Activity size={16} style={{ color: "var(--au-ink-2)" }} />,
    },
    {
      label: "Plan",
      value: subscription.plan,
      icon: <FileText size={16} style={{ color: "var(--au-ink-2)" }} />,
    },
  ];

  const handleUploadClick = () => {
    if (quota.remaining <= 0) {
      toast("You've reached your monthly upload limit. Upgrade to upload more.");
      router.push("/settings/billing");
      return;
    }
    router.push("/upload");
  };

  return (
    <main className="au-root">
      <div className="au-backRow">
        <button type="button" onClick={goBack} aria-label="Back" className="au-backBtn">
          <ChevronLeft size={22} strokeWidth={2} />
        </button>
      </div>

      <div className="au-outer">
        <div className="au-shell wk-shell">
          <div className="au-header" style={{ textAlign: "left" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 4 }}>
              <Avatar src={user.image ?? undefined} alt={user.name ?? user.username} size={40} />
              <div>
                <h1 className="au-title" style={{ textAlign: "left", marginBottom: 0, fontSize: 30, fontWeight: 750, letterSpacing: "-0.02em" }}>
                  {user.name ?? user.username}
                </h1>
                <p className="au-sub" style={{ textAlign: "left", marginTop: 4, fontSize: 15, color: C.ink3 }}>
                  @{user.username} · {subscription.plan} plan
                </p>
              </div>
            </div>
          </div>

          {/* Approved first-run banner: merge of creator hub into workspace */}
          {!creatorSetupComplete && (
            <div
              role="status"
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 16,
                flexWrap: "wrap",
                padding: "16px 20px",
                marginBottom: 20,
                borderRadius: R.rlg,
                border: `1px solid ${C.lineStrong}`,
                background: C.surface,
              }}
            >
              <div>
                <p style={{ margin: 0, fontSize: 16, fontWeight: 700, color: C.ink }}>You are approved. One more step.</p>
                <p style={{ margin: "4px 0 0", fontSize: 14, color: C.ink3 }}>
                  Finish your creator profile to unlock your full workspace.
                </p>
              </div>
              <button
                type="button"
                onClick={() => router.push("/creator/setup")}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  minHeight: 44,
                  padding: "0 20px",
                  borderRadius: R.rmd,
                  border: "1px solid transparent",
                  background: C.accentCta,
                  color: C.accentInk,
                  fontWeight: 650,
                  fontSize: 15,
                  cursor: "pointer",
                }}
              >
                Continue setup
              </button>
            </div>
          )}

          {showFreeUpsell(subscription.plan) && (
            <div
              role="status"
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 16,
                flexWrap: "wrap",
                padding: "16px 20px",
                marginBottom: 20,
                borderRadius: R.rlg,
                border: `1px solid ${C.lineStrong}`,
                background: C.surface,
              }}
            >
              <div>
                <p style={{ margin: 0, fontSize: 16, fontWeight: 700, color: C.ink }}>You are on the Free plan</p>
                <p style={{ margin: "4px 0 0", fontSize: 14, color: C.ink3 }}>
                  Upgrade to Silver or Gold for analytics, higher upload limits and priority review.
                </p>
              </div>
              <button
                type="button"
                onClick={() => router.push("/settings/billing?intent=creator")}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  minHeight: 44,
                  padding: "0 20px",
                  borderRadius: R.rmd,
                  border: "1px solid transparent",
                  background: C.accentCta,
                  color: C.accentInk,
                  fontWeight: 650,
                  fontSize: 15,
                  cursor: "pointer",
                }}
              >
                View plans
              </button>
            </div>
          )}

          <div className="wk-tabs" role="tablist" aria-label="Workspace sections">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "overview"}
              onClick={() => setActiveTab("overview")}
              className="wk-tabsBtn"
            >
              Overview
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "analytics"}
              onClick={() => setActiveTab("analytics")}
              className="wk-tabsBtn"
              disabled={!entitlements.analytics && !analyticsPreview}
              style={!entitlements.analytics && !analyticsPreview ? { opacity: 0.75 } : undefined}
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                Analytics
                {!entitlements.analytics && !analyticsPreview && (
                  <>
                    <Lock size={13} strokeWidth={2} aria-hidden />
                    <span style={{ fontSize: 12, opacity: 0.9 }}>(upgrade)</span>
                  </>
                )}
              </span>
            </button>
          </div>

          {activeTab === "overview" && (
            <>
              {!creatorSetupComplete ? (
                <div
                  className="au-card"
                  style={{ padding: 16, marginBottom: 20, textAlign: "left" }}
                  role="status"
                >
                  <h2 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: "var(--au-ink)" }}>
                    Finish your setup
                  </h2>
                  <p style={{ margin: "6px 0 12px", fontSize: 13, color: "var(--au-ink-2)" }}>
                    Add your creator profile so viewers know who made the video.
                  </p>
                  <button
                    type="button"
                    onClick={() => router.push("/creator/setup")}
                    className="au-btn au-btn--primary"
                  >
                    Continue setup
                  </button>
                </div>
              ) : (
                <div
                  className="au-card"
                  style={{ padding: 16, marginBottom: 20, textAlign: "left" }}
                  role="status"
                >
                  <h2 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: "var(--au-ink)" }}>
                    Your creator workspace is ready
                  </h2>
                  <p style={{ margin: "6px 0 0", fontSize: 13, color: "var(--au-ink-2)" }}>
                    {quota.remaining > 0
                      ? `${quota.remaining} of ${quota.limit} uploads left this month.`
                      : "You've used all your uploads this month  -  manage your plan to publish more."}
                  </p>
                </div>
              )}

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(2, 1fr)",
                  gap: 12,
                  marginBottom: 24,
                }}
              >
                {quickStats.map((stat) => (
                  <div
                    key={stat.label}
                    className="au-card"
                    style={{ padding: 16, textAlign: "center" }}
                  >
                    <div style={{ marginBottom: 8 }}>{stat.icon}</div>
                    <div style={{ fontSize: 20, fontWeight: 700, color: "var(--au-ink)" }}>
                      {stat.value}
                    </div>
                    <div style={{ fontSize: 11, color: "var(--au-ink-3)" }}>{stat.label}</div>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={handleUploadClick}
                className="au-btn au-btn--primary"
                style={{ marginBottom: 12 }}
              >
                <Upload size={16} style={{ marginRight: 8 }} />
                Upload video
              </button>

              <button
                type="button"
                onClick={() => router.push("/settings/billing")}
                className="au-btn au-btn--ghost"
                style={{ marginBottom: 24 }}
              >
                <ChevronRight size={16} style={{ marginRight: 8 }} />
                Manage plan & billing
              </button>

              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <button
                  type="button"
                  onClick={() => router.push("/settings")}
                  className="au-btn au-btn--ghost"
                >
                  <Settings size={16} style={{ marginRight: 8 }} />
                  Settings
                </button>
                <button
                  type="button"
                  onClick={() => router.push("/upload")}
                  className="au-btn au-btn--ghost"
                >
                  <FileText size={16} style={{ marginRight: 8 }} />
                  New upload
                </button>
              </div>
            </>
          )}

          {activeTab === "analytics" &&
            (entitlements.analytics || analyticsPreview ? (
              analyticsPreview ? (
                <WorkspaceAnalyticsV2 quota={quota} subscription={subscription} />
              ) : (
                <WorkspaceAnalytics quota={quota} subscription={subscription} />
              )
            ) : (
              <div className="wk-panel wk-state" role="status">
                <BarChart3 size={28} className="wk-stateIcon" aria-hidden />
                <p className="wk-stateTitle">Analytics are a paid-plan feature</p>
                <p className="wk-stateText">
                  The Creator Silver plan unlocks views, traffic sources and per-video performance.
                </p>
                <button
                  type="button"
                  onClick={() => router.push("/settings/billing")}
                  className="wk-btn"
                >
                  See Creator Silver
                </button>
              </div>
            ))}
        </div>
      </div>
    </main>
  );
}
