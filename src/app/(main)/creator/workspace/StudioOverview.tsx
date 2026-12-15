"use client";

import { useRouter } from "next/navigation";
import { Upload, Video, TrendingUp, BarChart3, Settings, CreditCard, ArrowRight } from "lucide-react";
import { useToast } from "@/lib/ui/Toast";
import { Entitlements } from "@/lib/entitlements/types";
import { colors as C, radius as R } from "@/design-system";

const card: React.CSSProperties = {
  background: C.surface,
  border: `1px solid ${C.line}`,
  borderRadius: R.rlg,
};

export function StudioOverview({
  entitlements,
  quota,
  subscription,
}: {
  entitlements: Entitlements;
  quota: { used: number; limit: number; remaining: number };
  subscription: { plan: string; status: string };
}) {
  const router = useRouter();
  const { toast } = useToast();

  const uploadsLeft = Math.max(quota.remaining, 0);
  const usagePct = quota.limit > 0 ? Math.round((quota.used / quota.limit) * 100) : 0;
  const analyticsLocked = !entitlements.analytics;

  const handleUploadClick = () => {
    if (uploadsLeft <= 0) {
      toast("You've reached your monthly upload limit. Upgrade to upload more.");
      router.push("/settings/billing");
      return;
    }
    router.push("/upload");
  };

  const stats = [
    {
      label: "Uploads this month",
      value: `${quota.used}/${quota.limit}`,
      hint: uploadsLeft > 0 ? `${uploadsLeft} remaining` : "Limit reached",
      icon: <Upload size={18} strokeWidth={2} />,
      accent: true,
    },
    {
      label: "Max resolution",
      value: entitlements.maxResolution,
      hint: "Per video",
      icon: <Video size={18} strokeWidth={2} />,
    },
    {
      label: "Analytics",
      value: analyticsLocked ? "Locked" : "Available",
      hint: analyticsLocked ? "Paid plan feature" : "Views & growth",
      icon: <BarChart3 size={18} strokeWidth={2} />,
    },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      {/* Page header */}
      <div className="st-pageHead" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 28, fontWeight: 750, letterSpacing: "-0.02em", color: C.ink }}>Overview</h1>
          <p style={{ margin: "4px 0 0", fontSize: 14, color: C.ink3 }}>
            {subscription.plan} plan · {subscription.status === "ACTIVE" ? "Active" : subscription.status}
          </p>
        </div>
        <button
          type="button"
          onClick={handleUploadClick}
          className="st-pageCta"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 10,
            minHeight: 46,
            padding: "0 22px",
            borderRadius: R.rmd,
            background: C.accentCta,
            color: C.accentInk,
            fontWeight: 700,
            fontSize: 15,
            cursor: "pointer",
            border: "1px solid transparent",
          }}
        >
          <Upload size={17} strokeWidth={2.25} />
          Upload a video
        </button>
      </div>

      {/* Stats */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 14 }}>
        {stats.map((s) => (
          <div key={s.label} style={{ ...card, padding: 18 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  width: 38,
                  height: 38,
                  borderRadius: R.rmd,
                  background: C.bg,
                  border: `1px solid ${C.line}`,
                  color: s.accent ? C.accent : C.ink3,
                }}
              >
                {s.icon}
              </span>
              <span style={{ fontSize: 12, color: C.ink4 }}>{s.hint}</span>
            </div>
            <div style={{ fontSize: 26, fontWeight: 750, letterSpacing: "-0.01em", color: C.ink }}>{s.value}</div>
            <div style={{ marginTop: 2, fontSize: 13, color: C.ink3 }}>{s.label}</div>
          </div>
        ))}
      </div>

      {/* Two-column work area */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 14 }}>
        <div style={{ ...card, padding: 20 }}>
          <p style={{ margin: 0, fontSize: 15, fontWeight: 700, color: C.ink }}>Monthly uploads</p>
          <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginTop: 10 }}>
            <span style={{ fontSize: 32, fontWeight: 750, letterSpacing: "-0.02em", color: C.ink }}>{quota.used}</span>
            <span style={{ fontSize: 14, color: C.ink3 }}>of {quota.limit} used</span>
            <span style={{ marginLeft: "auto", fontSize: 14, fontWeight: 700, color: C.ink2 }}>{usagePct}%</span>
          </div>
          <div style={{ marginTop: 12, height: 8, borderRadius: R.full, background: C.line, overflow: "hidden" }}>
            <div style={{ height: "100%", width: `${Math.min(usagePct, 100)}%`, background: C.accent, borderRadius: R.full }} />
          </div>
          <p style={{ margin: "12px 0 0", fontSize: 13, color: C.ink3 }}>
            {uploadsLeft > 0 ? `${uploadsLeft} uploads left this month.` : "You've used all your uploads for this month."}
          </p>
        </div>

        <div style={{ ...card, padding: 20 }}>
          <p style={{ margin: 0, fontSize: 15, fontWeight: 700, color: C.ink }}>Quick actions</p>
          <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 12 }}>
            <button
              type="button"
              onClick={() => router.push("/creator/workspace/videos")}
              style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 44, padding: "0 14px", borderRadius: R.rmd, border: `1px solid ${C.line}`, background: C.bg, color: C.ink, fontWeight: 650, fontSize: 14, cursor: "pointer" }}
            >
              <Video size={16} strokeWidth={2} />
              <span style={{ flex: 1, textAlign: "left" }}>All videos</span>
              <ArrowRight size={15} strokeWidth={2} />
            </button>
            <button
              type="button"
              onClick={() => router.push("/settings/billing")}
              style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 44, padding: "0 14px", borderRadius: R.rmd, border: `1px solid ${C.line}`, background: C.bg, color: C.ink, fontWeight: 650, fontSize: 14, cursor: "pointer" }}
            >
              <CreditCard size={16} strokeWidth={2} />
              <span style={{ flex: 1, textAlign: "left" }}>Manage plan & billing</span>
              <ArrowRight size={15} strokeWidth={2} />
            </button>
            <button
              type="button"
              onClick={() => router.push("/settings")}
              style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 44, padding: "0 14px", borderRadius: R.rmd, border: `1px solid ${C.line}`, background: C.bg, color: C.ink, fontWeight: 650, fontSize: 14, cursor: "pointer" }}
            >
              <Settings size={16} strokeWidth={2} />
              <span style={{ flex: 1, textAlign: "left" }}>Settings</span>
              <ArrowRight size={15} strokeWidth={2} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
