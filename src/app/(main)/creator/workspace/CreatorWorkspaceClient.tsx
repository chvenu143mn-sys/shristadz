"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useBack } from "@/hooks/useBack";
import { Upload, BarChart3, Settings, FileText, Clock, ChevronRight, Activity, ChevronLeft, Lock, Video, TrendingUp, Zap } from "lucide-react";
import { useToast } from "@/lib/ui/Toast";
import { Avatar } from "@/lib/ui/Avatar";
import { WorkspaceAnalytics } from "./WorkspaceAnalytics";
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
  hint?: string;
  icon: React.ReactNode;
};

const cardStyle: React.CSSProperties = {
  background: C.surface,
  border: `1px solid ${C.line}`,
  borderRadius: R.rlg,
};

const chipStyle: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
  padding: "5px 12px",
  borderRadius: R.full,
  border: `1px solid ${C.lineStrong}`,
  background: C.bg,
  fontSize: 12.5,
  fontWeight: 650,
  color: C.ink2,
  whiteSpace: "nowrap",
};

const primaryBtn: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  gap: 8,
  minHeight: 48,
  padding: "0 24px",
  borderRadius: R.rmd,
  border: "1px solid transparent",
  background: C.accentCta,
  color: C.accentInk,
  fontWeight: 650,
  fontSize: 15,
  cursor: "pointer",
};

const ghostBtn: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  gap: 8,
  minHeight: 48,
  padding: "0 24px",
  borderRadius: R.rmd,
  border: `1px solid ${C.lineStrong}`,
  background: "transparent",
  color: C.ink,
  fontWeight: 650,
  fontSize: 15,
  cursor: "pointer",
  textDecoration: "none",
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

  const analyticsPreview = process.env.NEXT_PUBLIC_ANALYTICS_PREVIEW === "true";
  const analyticsLocked = !entitlements.analytics && !analyticsPreview;

  const [activeTab, setActiveTab] = useState<"overview" | "analytics">("overview");

  const uploadsLeft = Math.max(quota.remaining, 0);
  const usagePct = quota.limit > 0 ? Math.round((quota.used / quota.limit) * 100) : 0;

  const quickStats: QuickStat[] = [
    {
      label: "Uploads this month",
      value: `${quota.used}/${quota.limit}`,
      hint: `${uploadsLeft} remaining`,
      icon: <Upload size={17} strokeWidth={2} />,
    },
    {
      label: "Uploads left",
      value: `${uploadsLeft}`,
      hint: usagePct >= 100 ? "Limit reached" : `${usagePct}% used`,
      icon: <Clock size={17} strokeWidth={2} />,
    },
    {
      label: "Max resolution",
      value: entitlements.maxResolution,
      hint: "Per video",
      icon: <Video size={17} strokeWidth={2} />,
    },
    {
      label: "Plan",
      value: subscription.plan,
      hint: subscription.status === "ACTIVE" ? "Active" : subscription.status,
      icon: <TrendingUp size={17} strokeWidth={2} />,
    },
  ];

  const handleUploadClick = () => {
    if (uploadsLeft <= 0) {
      toast("You've reached your monthly upload limit. Upgrade to upload more.");
      router.push("/settings/billing");
      return;
    }
    router.push("/upload");
  };

  const statIconColor = (i: number) => (i === 0 ? C.accent : C.ink3);

  return (
    <main className="au-root">
      <div className="au-backRow">
        <button type="button" onClick={goBack} aria-label="Back" className="au-backBtn">
          <ChevronLeft size={22} strokeWidth={2} />
        </button>
      </div>

      <div className="au-outer">
        <div className="au-shell wk-shell">
          {/* Header */}
          <div className="au-header" style={{ textAlign: "left" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
              <Avatar src={user.image ?? undefined} alt={user.name ?? user.username} size={48} />
              <div style={{ minWidth: 0 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                  <h1
                    className="au-title"
                    style={{ textAlign: "left", marginBottom: 0, fontSize: 28, fontWeight: 750, letterSpacing: "-0.02em" }}
                  >
                    {user.name ?? user.username}
                  </h1>
                  <span style={chipStyle}>
                    <span aria-hidden style={{ width: 7, height: 7, borderRadius: R.full, background: C.success }} />
                    {subscription.plan} plan
                  </span>
                </div>
                <p style={{ margin: "4px 0 0", fontSize: 14, color: C.ink3 }}>
                  @{user.username} · {subscription.plan} plan
                </p>
              </div>
            </div>
          </div>

          {/* First-run / upsell banners */}
          {!creatorSetupComplete && (
            <div style={{ ...cardStyle, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, flexWrap: "wrap", padding: "16px 20px", marginBottom: 20 }} role="status">
              <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 40, height: 40, borderRadius: R.rmd, background: C.accentSoft, color: C.accent, flex: "none" }}>
                  <Zap size={19} strokeWidth={2} />
                </span>
                <div>
                  <p style={{ margin: 0, fontSize: 15.5, fontWeight: 700, color: C.ink }}>You are approved. One more step.</p>
                  <p style={{ margin: "3px 0 0", fontSize: 13.5, color: C.ink3 }}>
                    Finish your creator profile to unlock your full workspace.
                  </p>
                </div>
              </div>
              <button type="button" onClick={() => router.push("/creator/setup")} style={primaryBtn}>
                Continue setup
              </button>
            </div>
          )}

          {showFreeUpsell(subscription.plan) && (
            <div style={{ ...cardStyle, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, flexWrap: "wrap", padding: "16px 20px", marginBottom: 20 }} role="status">
              <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 40, height: 40, borderRadius: R.rmd, background: C.accentSoft, color: C.accent, flex: "none" }}>
                  <TrendingUp size={19} strokeWidth={2} />
                </span>
                <div>
                  <p style={{ margin: 0, fontSize: 15.5, fontWeight: 700, color: C.ink }}>You are on the Free plan</p>
                  <p style={{ margin: "3px 0 0", fontSize: 13.5, color: C.ink3 }}>
                    Upgrade to Silver or Gold for analytics, higher upload limits and priority review.
                  </p>
                </div>
              </div>
              <button type="button" onClick={() => router.push("/settings/billing?intent=creator")} style={primaryBtn}>
                View plans
              </button>
            </div>
          )}

          {/* Tabs */}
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
              disabled={analyticsLocked}
              style={analyticsLocked ? { opacity: 0.75 } : undefined}
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                Analytics
                {analyticsLocked && (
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
              {/* Status card */}
              <div style={{ ...cardStyle, padding: 18, marginBottom: 16 }} role="status">
                {!creatorSetupComplete ? (
                  <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap", justifyContent: "space-between" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                      <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 36, height: 36, borderRadius: R.full, background: C.accentSoft, color: C.accent, flex: "none" }}>
                        <FileText size={17} strokeWidth={2} />
                      </span>
                      <div>
                        <p style={{ margin: 0, fontSize: 15, fontWeight: 700, color: C.ink }}>Finish your setup</p>
                        <p style={{ margin: "2px 0 0", fontSize: 13.5, color: C.ink3 }}>
                          Add your creator profile so viewers know who made the video.
                        </p>
                      </div>
                    </div>
                    <button type="button" onClick={() => router.push("/creator/setup")} className="au-btn au-btn--primary">
                      Continue setup
                    </button>
                  </div>
                ) : (
                  <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap", justifyContent: "space-between" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                      <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 36, height: 36, borderRadius: R.full, background: C.accentSoft, color: C.accent, flex: "none" }}>
                        <Activity size={17} strokeWidth={2} />
                      </span>
                      <div>
                        <p style={{ margin: 0, fontSize: 15, fontWeight: 700, color: C.ink }}>Your creator workspace is ready</p>
                        <p style={{ margin: "2px 0 0", fontSize: 13.5, color: C.ink3 }}>
                          {uploadsLeft > 0
                            ? `${uploadsLeft} of ${quota.limit} uploads left this month.`
                            : "You've used all your uploads this month — manage your plan to publish more."}
                        </p>
                      </div>
                    </div>
                    <div style={{ minWidth: 160, maxWidth: 260 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: C.ink3, marginBottom: 6 }}>
                        <span>{quota.used} used</span>
                        <span>{quota.limit} limit</span>
                      </div>
                      <div style={{ height: 6, borderRadius: R.full, background: C.line, overflow: "hidden" }}>
                        <div style={{ height: "100%", width: `${Math.min(usagePct, 100)}%`, background: C.accent, borderRadius: R.full }} />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Stats */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                  gap: 12,
                  marginBottom: 24,
                }}
              >
                {quickStats.map((stat, i) => (
                  <div key={stat.label} style={{ ...cardStyle, padding: 18 }}>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
                      <span
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          width: 34,
                          height: 34,
                          borderRadius: R.rmd,
                          background: C.bg,
                          border: `1px solid ${C.line}`,
                          color: statIconColor(i),
                          flex: "none",
                        }}
                      >
                        {stat.icon}
                      </span>
                      {stat.hint && (
                        <span style={{ fontSize: 12, color: C.ink3 }}>{stat.hint}</span>
                      )}
                    </div>
                    <div style={{ fontSize: 24, fontWeight: 750, letterSpacing: "-0.01em", color: C.ink }}>
                      {stat.value}
                    </div>
                    <div style={{ marginTop: 2, fontSize: 13, color: C.ink3 }}>{stat.label}</div>
                  </div>
                ))}
              </div>

              {/* Primary actions */}
              <div style={{ display: "grid", gap: 12, marginBottom: 24 }}>
                <button type="button" onClick={handleUploadClick} style={{ ...primaryBtn, width: "100%" }}>
                  <Upload size={17} strokeWidth={2} />
                  Upload video
                </button>
                <button type="button" onClick={() => router.push("/settings/billing")} style={{ ...ghostBtn, width: "100%" }}>
                  Manage plan & billing
                  <ChevronRight size={16} strokeWidth={2} />
                </button>
              </div>

              {/* Secondary links */}
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <button type="button" onClick={() => router.push("/settings")} style={ghostBtn}>
                  <Settings size={16} strokeWidth={2} />
                  Settings
                </button>
                <button type="button" onClick={() => router.push("/upload")} style={ghostBtn}>
                  <FileText size={16} strokeWidth={2} />
                  New upload
                </button>
              </div>
            </>
          )}

          {activeTab === "analytics" &&
            (entitlements.analytics || analyticsPreview ? (
              <WorkspaceAnalytics quota={quota} subscription={subscription} allVideos={entitlements.analytics || analyticsPreview} />
            ) : (
              <div className="wk-panel wk-state" role="status">
                <BarChart3 size={28} className="wk-stateIcon" aria-hidden />
                <p className="wk-stateTitle">Analytics are a paid-plan feature</p>
                <p className="wk-stateText">
                  The Creator Silver plan unlocks views, traffic sources and per-video performance.
                </p>
                <button type="button" onClick={() => router.push("/settings/billing")} className="wk-btn">
                  See Creator Silver
                </button>
              </div>
            ))}
        </div>
      </div>
    </main>
  );
}
