"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useBack } from "@/hooks/useBack";
import {
  Upload,
  BarChart3,
  Settings,
  Clock,
  ChevronLeft,
  Video,
  TrendingUp,
  Sparkles,
  ArrowRight,
  LayoutGrid,
  PlayCircle,
} from "lucide-react";
import { useToast } from "@/lib/ui/Toast";
import { Avatar } from "@/lib/ui/Avatar";
import { WorkspaceAnalytics } from "./WorkspaceAnalytics";
import { VideosTab } from "./VideosTab";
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

type TabId = "overview" | "videos" | "analytics";

const card: React.CSSProperties = {
  background: C.surface,
  border: `1px solid ${C.line}`,
  borderRadius: R.rlg,
};

const pill: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 7,
  padding: "5px 13px",
  borderRadius: R.full,
  border: `1px solid ${C.lineStrong}`,
  background: C.bg,
  fontSize: 12.5,
  fontWeight: 650,
  color: C.ink2,
  whiteSpace: "nowrap",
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

  const [tab, setTab] = useState<TabId>("overview");

  const uploadsLeft = Math.max(quota.remaining, 0);
  const usagePct = quota.limit > 0 ? Math.round((quota.used / quota.limit) * 100) : 0;

  const kpis = [
    {
      key: "uploads",
      label: "Uploads this month",
      value: `${quota.used}/${quota.limit}`,
      hint: uploadsLeft > 0 ? `${uploadsLeft} remaining` : "Limit reached",
      icon: <Upload size={18} strokeWidth={2} />,
    },
    {
      key: "plan",
      label: "Plan",
      value: subscription.plan,
      hint: subscription.status === "ACTIVE" ? "Active" : subscription.status,
      icon: <TrendingUp size={18} strokeWidth={2} />,
    },
    {
      key: "resolution",
      label: "Max resolution",
      value: entitlements.maxResolution,
      hint: "Per video",
      icon: <Video size={18} strokeWidth={2} />,
    },
    {
      key: "analytics",
      label: "Analytics",
      value: analyticsLocked ? "Locked" : "Available",
      hint: analyticsLocked ? "Paid plan feature" : "Views & growth",
      icon: <BarChart3 size={18} strokeWidth={2} />,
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

  const tabs: Array<{ id: TabId; label: string; icon: React.ReactNode; locked?: boolean }> = [
    { id: "overview", label: "Overview", icon: <LayoutGrid size={16} strokeWidth={2} /> },
    { id: "videos", label: "Videos", icon: <PlayCircle size={16} strokeWidth={2} /> },
    {
      id: "analytics",
      label: analyticsLocked ? "Analytics (upgrade)" : "Analytics",
      icon: <BarChart3 size={16} strokeWidth={2} />,
      locked: analyticsLocked,
    },
  ];

  return (
    <main className="au-root">
      <div className="au-backRow">
        <button type="button" onClick={goBack} aria-label="Back" className="au-backBtn">
          <ChevronLeft size={22} strokeWidth={2} />
        </button>
      </div>

      <div className="au-outer">
        <div className="au-shell wk-shell" style={{ maxWidth: 860 }}>
          {/* Studio header */}
          <header style={{ marginBottom: 28 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
              <Avatar src={user.image ?? undefined} alt={user.name ?? user.username} size={52} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <p style={{ margin: 0, fontSize: 13, color: C.ink3, fontWeight: 600 }}>
                  Creator studio
                </p>
                <h1
                  className="au-title"
                  style={{ textAlign: "left", margin: "2px 0 0", fontSize: 30, fontWeight: 750, letterSpacing: "-0.025em" }}
                >
                  {user.name ?? user.username}
                </h1>
                <p style={{ margin: "3px 0 0", fontSize: 13.5, color: C.ink3 }}>
                  @{user.username}
                </p>
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <span style={pill}>
                  <span aria-hidden style={{ width: 7, height: 7, borderRadius: R.full, background: C.success }} />
                  {subscription.plan} plan
                </span>
                <button
                  type="button"
                  onClick={() => router.push("/settings/billing")}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    minHeight: 34,
                    padding: "0 14px",
                    borderRadius: R.full,
                    border: `1px solid ${C.lineStrong}`,
                    background: "transparent",
                    color: C.ink,
                    fontSize: 13,
                    fontWeight: 650,
                    cursor: "pointer",
                  }}
                >
                  Manage plan
                  <ArrowRight size={14} strokeWidth={2} />
                </button>
              </div>
            </div>
          </header>

          {/* Banners */}
          {!creatorSetupComplete && (
            <div style={{ ...card, display: "flex", alignItems: "center", gap: 14, padding: "16px 20px", marginBottom: 16 }} role="status">
              <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 40, height: 40, borderRadius: R.rmd, background: C.accentSoft, color: C.accent, flex: "none" }}>
                <Sparkles size={19} strokeWidth={2} />
              </span>
              <div style={{ flex: 1 }}>
                <p style={{ margin: 0, fontSize: 15, fontWeight: 700, color: C.ink }}>Finish your setup</p>
                <p style={{ margin: "2px 0 0", fontSize: 13.5, color: C.ink3 }}>
                  Add your creator profile so viewers know who made the video.
                </p>
              </div>
              <button
                type="button"
                onClick={() => router.push("/creator/setup")}
                style={{ display: "inline-flex", alignItems: "center", gap: 8, minHeight: 42, padding: "0 18px", borderRadius: R.rmd, background: C.accentCta, color: C.accentInk, fontWeight: 650, fontSize: 14, cursor: "pointer", border: "1px solid transparent" }}
              >
                Continue setup
              </button>
            </div>
          )}

          {showFreeUpsell(subscription.plan) && (
            <div style={{ ...card, display: "flex", alignItems: "center", gap: 14, padding: "16px 20px", marginBottom: 16 }} role="status">
              <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 40, height: 40, borderRadius: R.rmd, background: C.accentSoft, color: C.accent, flex: "none" }}>
                <TrendingUp size={19} strokeWidth={2} />
              </span>
              <div style={{ flex: 1 }}>
                <p style={{ margin: 0, fontSize: 15, fontWeight: 700, color: C.ink }}>Unlock analytics & more</p>
                <p style={{ margin: "2px 0 0", fontSize: 13.5, color: C.ink3 }}>
                  Silver and Gold add analytics, higher upload limits and priority review.
                </p>
              </div>
              <button
                type="button"
                onClick={() => router.push("/settings/billing?intent=creator")}
                style={{ display: "inline-flex", alignItems: "center", gap: 8, minHeight: 42, padding: "0 18px", borderRadius: R.rmd, background: C.accentCta, color: C.accentInk, fontWeight: 650, fontSize: 14, cursor: "pointer", border: "1px solid transparent" }}
              >
                View plans
              </button>
            </div>
          )}

          {/* Tabs */}
          <div
            role="tablist"
            aria-label="Workspace sections"
            style={{
              display: "flex",
              gap: 6,
              padding: 5,
              borderRadius: R.rmd,
              background: C.bg,
              border: `1px solid ${C.line}`,
              marginBottom: 24,
              overflowX: "auto",
            }}
          >
            {tabs.map((t) => {
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  disabled={t.locked}
                  onClick={() => setTab(t.id)}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 7,
                    minHeight: 40,
                    padding: "0 16px",
                    borderRadius: R.rmd,
                    border: "1px solid transparent",
                    background: active ? C.surface : "transparent",
                    color: active ? C.ink : t.locked ? C.ink4 : C.ink3,
                    fontWeight: 650,
                    fontSize: 14,
                    cursor: t.locked ? "not-allowed" : "pointer",
                    boxShadow: active ? `0 1px 0 ${C.lineStrong}` : undefined,
                    whiteSpace: "nowrap",
                  }}
                >
                  {t.icon}
                  {t.label}
                </button>
              );
            })}
          </div>

          {/* Overview */}
          {tab === "overview" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12 }}>
                {kpis.map((k) => (
                  <div key={k.key} style={{ ...card, padding: 18 }}>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
                      <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 38, height: 38, borderRadius: R.rmd, background: C.bg, border: `1px solid ${C.line}`, color: k.key === "uploads" ? C.accent : C.ink3 }}>
                        {k.icon}
                      </span>
                      <span style={{ fontSize: 12, color: C.ink4 }}>{k.hint}</span>
                    </div>
                    <div style={{ fontSize: 26, fontWeight: 750, letterSpacing: "-0.01em", color: C.ink }}>{k.value}</div>
                    <div style={{ marginTop: 2, fontSize: 13, color: C.ink3 }}>{k.label}</div>
                  </div>
                ))}
              </div>

              <div style={{ ...card, padding: 20 }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap", marginBottom: 14 }}>
                  <div>
                    <p style={{ margin: 0, fontSize: 15.5, fontWeight: 700, color: C.ink }}>Monthly uploads</p>
                    <p style={{ margin: "2px 0 0", fontSize: 13.5, color: C.ink3 }}>
                      {quota.used} of {quota.limit} used
                    </p>
                  </div>
                  <span style={{ fontSize: 13, fontWeight: 700, color: C.ink2 }}>{usagePct}%</span>
                </div>
                <div style={{ height: 8, borderRadius: R.full, background: C.line, overflow: "hidden" }}>
                  <div style={{ height: "100%", width: `${Math.min(usagePct, 100)}%`, background: C.accent, borderRadius: R.full }} />
                </div>
                <button
                  type="button"
                  onClick={handleUploadClick}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 10,
                    marginTop: 18,
                    minHeight: 52,
                    width: "100%",
                    borderRadius: R.rmd,
                    background: C.accentCta,
                    color: C.accentInk,
                    fontWeight: 700,
                    fontSize: 15.5,
                    cursor: "pointer",
                    border: "1px solid transparent",
                  }}
                >
                  <Upload size={18} strokeWidth={2.25} />
                  Upload a video
                </button>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12 }}>
                <button
                  type="button"
                  onClick={() => router.push("/settings")}
                  style={{ ...card, display: "flex", alignItems: "center", gap: 12, padding: "16px 18px", color: C.ink, fontWeight: 650, fontSize: 14.5, cursor: "pointer", textAlign: "left" }}
                >
                  <Settings size={18} strokeWidth={2} />
                  <span style={{ flex: 1 }}>Settings</span>
                  <ArrowRight size={16} strokeWidth={2} />
                </button>
                <button
                  type="button"
                  onClick={() => setTab("videos")}
                  style={{ ...card, display: "flex", alignItems: "center", gap: 12, padding: "16px 18px", color: C.ink, fontWeight: 650, fontSize: 14.5, cursor: "pointer", textAlign: "left" }}
                >
                  <PlayCircle size={18} strokeWidth={2} />
                  <span style={{ flex: 1 }}>All videos</span>
                  <ArrowRight size={16} strokeWidth={2} />
                </button>
              </div>
            </div>
          )}

          {/* Videos */}
          {tab === "videos" && <VideosTab />}

          {/* Analytics */}
          {tab === "analytics" &&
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
