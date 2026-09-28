"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useBack } from "@/hooks/useBack";
import { Upload, BarChart3, Settings, FileText, Clock, ChevronRight, Activity, ChevronLeft } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { Avatar } from "@/components/ui/Avatar";
import { Entitlements } from "@/lib/entitlements/types";
import "@/features/auth/auth.css";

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
        <div className="au-shell">
          <div className="au-header" style={{ textAlign: "left" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 4 }}>
              <Avatar src={user.image ?? undefined} alt={user.name ?? user.username} size={40} />
              <div>
                <h1 className="au-title" style={{ textAlign: "left", marginBottom: 0 }}>
                  {user.name ?? user.username}
                </h1>
                <p className="au-sub" style={{ textAlign: "left", marginTop: 4 }}>
                  @{user.username} · {subscription.plan} plan
                </p>
              </div>
            </div>
          </div>

          <div style={{ display: "flex", gap: 8, marginBottom: 24 }}>
            <button
              type="button"
              onClick={() => setActiveTab("overview")}
              className={`au-btn ${activeTab === "overview" ? "au-btn--primary" : "au-btn--ghost"}`}
              style={{ flex: 1 }}
            >
              Overview
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("analytics")}
              className={`au-btn ${activeTab === "analytics" ? "au-btn--primary" : "au-btn--ghost"}`}
              style={{ flex: 1 }}
              disabled={!entitlements.analytics}
            >
              Analytics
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
                      : "You've used all your uploads this month — manage your plan to publish more."}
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
                  Drafts
                </button>
              </div>
            </>
          )}

          {activeTab === "analytics" && (
            <div style={{ textAlign: "center", padding: "40px 16px" }}>
              <BarChart3 size={48} style={{ color: "var(--au-ink-3)", marginBottom: 16 }} />
              <h2 className="au-onboardingTitle">Analytics coming soon</h2>
              <p className="au-onboardingBodyText">
                {entitlements.analytics
                  ? "Your video analytics dashboard is being prepared."
                  : "Analytics are available on the Creator Silver plan."}
              </p>
              {!entitlements.analytics && (
                <button
                  type="button"
                  onClick={() => router.push("/settings/billing")}
                  className="au-btn au-btn--primary"
                  style={{ marginTop: 16 }}
                >
                  Upgrade to Pro
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
