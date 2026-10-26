"use client";

import React, { useState } from "react";
import { Check, Compass, Video, Store, ArrowRight, RotateCcw, Loader2 } from "lucide-react";
import type { TempOnboardingData } from "../../types";

export default function ReadyLaunchStep({
  data,
  categoryNames = {},
  onRestart,
  onLaunch,
  isSubmitting = false,
  submitError = null,
  showPreviewBar = false,
}: {
  data: TempOnboardingData;
  categoryNames?: Record<string, string>;
  onRestart: () => void;
  onLaunch: () => void;
  isSubmitting?: boolean;
  submitError?: string | null;
  showPreviewBar?: boolean;
}) {
  const [simulatedLaunch, setSimulatedLaunch] = useState(false);

  const roleTitle =
    data.intent === "creator"
      ? "Creator (Application Required)"
      : data.intent === "brand"
        ? "Brand Deals (Application Required)"
        : "Watch & Discover";

  const destination =
    data.intent === "creator"
      ? "/settings/billing?intent=creator"
      : data.intent === "brand"
        ? "/brand/application"
        : "/feed";

  const handleLaunchClick = () => {
    setSimulatedLaunch(true);
    onLaunch();
  };

  const initial = (data.displayName || data.username || "G").charAt(0).toUpperCase();

  return (
    <section className="tob-screen" aria-labelledby="tob-ready-heading">
      <div className="tob-celebrate-wrap">
        <div className="tob-celebrate-glow-icon">
          <Check size={36} strokeWidth={3} />
        </div>

        <h1
          id="tob-ready-heading"
          className="tob-title"
          style={{ wordBreak: "break-word", overflowWrap: "anywhere" }}
        >
          You&apos;re all set, {data.displayName || `@${data.username}`}!
        </h1>

        <p className="tob-subtitle" style={{ maxWidth: 460 }}>
          Your profile is claimed and your discovery feed is tuned to your favorite niches.
        </p>

        {/* Apple Wallet-style VIP Discovery Pass */}
        <div className="tob-vip-pass">
          <div className="tob-pass-top">
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#ff5722" }} />
              <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: "0.08em", color: "rgba(255,255,255,0.7)" }}>
                GETNAYI DISCOVERY PASS
              </span>
            </div>
            <span style={{ fontSize: 9.5, fontWeight: 800, padding: "2px 8px", borderRadius: 4, background: "rgba(255,87,34,0.18)", color: "#ff8a50", textTransform: "uppercase" }}>
              {data.intent === "creator" ? "CREATOR APPLICANT" : data.intent === "brand" ? "BRAND APPLICANT" : "VIP DISCOVERY"}
            </span>
          </div>

          <div className="tob-pass-mid">
            <div className="tob-pass-avatar">
              {data.avatarUrl ? (
                <img
                  src={data.avatarUrl}
                  alt="Avatar"
                  style={{ width: "100%", height: "100%", borderRadius: "50%", objectFit: "cover", objectPosition: "center top" }}
                />
              ) : (
                <span>{initial}</span>
              )}
            </div>
            <div style={{ flex: 1, minWidth: 0, overflow: "hidden" }}>
              <div
                style={{
                  fontSize: 15,
                  fontWeight: 800,
                  color: "#ffffff",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {data.displayName || "Alex Doe"}
              </div>
              <div
                style={{
                  fontSize: 12,
                  fontWeight: 600,
                  color: "rgba(255,255,255,0.6)",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                @{data.username || "alex"}
              </div>
            </div>
          </div>

          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", margin: "10px 0" }}>
            {data.selectedCategories.length > 0 ? (
              data.selectedCategories.map((s) => (
                <span key={s} style={{ fontSize: 10, fontWeight: 700, padding: "2px 7px", borderRadius: 4, background: "rgba(255,255,255,0.06)", color: "rgba(255,255,255,0.8)" }}>
                  {categoryNames[s] || s}
                </span>
              ))
            ) : (
              <span style={{ fontSize: 10, color: "rgba(255,255,255,0.4)" }}>Curated Discovery</span>
            )}
          </div>

          <div className="tob-pass-barcode">
            <div style={{ display: "flex", gap: 3, alignItems: "center", justifyContent: "center" }}>
              {Array.from({ length: 36 }).map((_, i) => (
                <span
                  key={i}
                  style={{
                    display: "inline-block",
                    height: 20,
                    width: i % 4 === 0 ? 3 : i % 2 === 0 ? 2 : 1,
                    background: "#ffffff",
                    opacity: i % 5 === 0 ? 0.3 : 0.8,
                  }}
                />
              ))}
            </div>
            <div style={{ fontSize: 9.5, color: "rgba(255,255,255,0.45)", letterSpacing: "0.1em", marginTop: 4 }}>
              GN-{(data.username || "PASS").toUpperCase()}-2026
            </div>
          </div>
        </div>

        {/* Configuration Summary Card */}
        <div className="tob-summary-card">
          <div className="tob-summary-row">
            <span className="tob-summary-label">Handle</span>
            <span
              className="tob-summary-val"
              style={{
                color: "#ff7e54",
                maxWidth: "60%",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
                textAlign: "right",
              }}
            >
              @{data.username || "anonymous"}
            </span>
          </div>

          <div className="tob-summary-row">
            <span className="tob-summary-label">Display Name</span>
            <span
              className="tob-summary-val"
              style={{
                maxWidth: "60%",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
                textAlign: "right",
              }}
            >
              {data.displayName || "Not specified"}
            </span>
          </div>

          <div className="tob-summary-row">
            <span className="tob-summary-label">Selected Mode</span>
            <span className="tob-summary-val" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              {data.intent === "creator" ? (
                <Video size={13} style={{ color: "#e8491d" }} />
              ) : data.intent === "brand" ? (
                <Store size={13} style={{ color: "#e8491d" }} />
              ) : (
                <Compass size={13} style={{ color: "#e8491d" }} />
              )}
              <span>{roleTitle}</span>
            </span>
          </div>

          <div className="tob-summary-row">
            <span className="tob-summary-label">Target Destination</span>
            <span className="tob-summary-val" style={{ color: "rgba(255,255,255,0.7)", fontFamily: "monospace", fontSize: 12 }}>
              {destination}
            </span>
          </div>
        </div>

        {submitError && (
          <div
            style={{
              padding: "10px 16px",
              borderRadius: 12,
              background: "rgba(239, 68, 68, 0.15)",
              border: "1px solid rgba(239, 68, 68, 0.35)",
              color: "#fca5a5",
              fontSize: 12.5,
              fontWeight: 600,
              marginBottom: 16,
              textAlign: "center",
            }}
          >
            {submitError}
          </div>
        )}

        {showPreviewBar && simulatedLaunch && !isSubmitting && (
          <div
            style={{
              padding: "10px 16px",
              borderRadius: 12,
              background: "rgba(74,222,128,0.12)",
              border: "1px solid rgba(74,222,128,0.3)",
              color: "#4ade80",
              fontSize: 12.5,
              fontWeight: 600,
              marginBottom: 16,
              display: "flex",
              alignItems: "center",
              gap: 8,
            }}
          >
            <Check size={14} />
            <span>Success! In production, this completes onboarding and routes to {destination}</span>
          </div>
        )}
      </div>

      <button
        type="button"
        className="tob-cta"
        onClick={handleLaunchClick}
        disabled={isSubmitting}
        style={isSubmitting ? { opacity: 0.8, cursor: "wait" } : undefined}
      >
        {isSubmitting ? (
          <>
            <Loader2 size={16} className="animate-spin" />
            <span>Launching Getnayi…</span>
          </>
        ) : (
          <>
            <span>
              {data.intent === "creator"
                ? "Continue to Creator Application"
                : data.intent === "brand"
                  ? "Continue to Brand Application"
                  : "Launch Discovery Feed"}
            </span>
            <ArrowRight size={16} strokeWidth={2.5} />
          </>
        )}
      </button>

      <button
        type="button"
        className="tob-secondary-btn"
        onClick={onRestart}
        disabled={isSubmitting}
      >
        <RotateCcw size={14} />
        <span>{showPreviewBar ? "Restart Sandbox Flow" : "Edit Selections"}</span>
      </button>
    </section>
  );
}
