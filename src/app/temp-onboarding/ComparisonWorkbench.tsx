"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Smartphone, Monitor } from "lucide-react";
import { completeOnboarding, saveOnboardingIntent } from "@/lib/supabase/flow-actions";
import { trackEvent } from "@/services/analytics";
import TempOnboardingFlow from "./TempOnboardingFlow";
import PraisedDesktopFlow from "./desktop/PraisedDesktopFlow";
import type { CategoryItem, CreatorHighlight, TempOnboardingData } from "./types";
import "./temp-onboarding.css";

type ActiveDevice = "desktop" | "mobile";

export default function ComparisonWorkbench({
  categories = [],
  creators = [],
  initialDevice = "desktop",
  initialUsername = "",
  initialName = "",
  initialAvatarUrl = null,
  showPreviewBar = false,
  showSwitcher = false,
  onComplete,
}: {
  categories: CategoryItem[];
  creators: CreatorHighlight[];
  initialDevice?: "desktop" | "mobile";
  initialUsername?: string;
  initialName?: string;
  initialAvatarUrl?: string | null;
  showPreviewBar?: boolean;
  showSwitcher?: boolean;
  onComplete?: (data: TempOnboardingData) => Promise<void> | void;
}) {
  const router = useRouter();
  const [device, setDevice] = useState<ActiveDevice>(initialDevice);
  const [showPill, setShowPill] = useState(showSwitcher);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    // Check URL query param first (?view=mobile or ?view=desktop)
    const params = new URLSearchParams(window.location.search);
    const viewParam = params.get("view");
    if (viewParam === "mobile" || viewParam === "desktop") {
      setDevice(viewParam);
    }
    if (showSwitcher && (params.get("switcher") === "true" || params.get("preview") === "true")) {
      setShowPill(true);
    }

    // Default by screen width: mobile devices / mobile Chrome (< 768px) get mobile PWA, desktop gets desktop
    if (!viewParam) {
      const isMobile = window.innerWidth < 768;
      setDevice(isMobile ? "mobile" : "desktop");
    }

    const handleResize = () => {
      const currentParam = new URLSearchParams(window.location.search).get("view");
      if (!currentParam) {
        setDevice(window.innerWidth < 768 ? "mobile" : "desktop");
      }
    };

    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const handleLaunch = async (data: TempOnboardingData) => {
    if (onComplete) {
      await onComplete(data);
      return;
    }

    if (isSubmitting) return;
    setIsSubmitting(true);
    setSubmitError(null);

    const intent =
      data.intent === "creator"
        ? "CREATOR"
        : data.intent === "brand"
          ? "BRAND"
          : null;

    const target =
      data.intent === "creator"
        ? "/settings/billing?intent=creator"
        : data.intent === "brand"
          ? "/brand/application"
          : "/feed";

    try {
      if (intent) {
        await saveOnboardingIntent(intent);
      }
    } catch (err) {
      console.error("[onboarding] saveOnboardingIntent failed:", err);
    }

    try {
      const result = await completeOnboarding(
        data.avatarUrl ? { avatarUrl: data.avatarUrl } : undefined,
        data.username?.trim() || undefined,
        undefined,
        data.selectedCategories.length > 0 ? data.selectedCategories : undefined,
      );

      if (!result.ok) {
        setSubmitError(result.error || "Failed to save profile. Please try again.");
        setIsSubmitting(false);
        return;
      }

      trackEvent({
        name: "onboarding_completed",
        properties: {
          choseUsername: Boolean(data.username),
          choseInterests: data.selectedCategories.length > 0,
          intent: data.intent,
        },
      });

      router.replace(target);
      router.refresh();
    } catch (err) {
      console.error("[onboarding] complete failed:", err);
      router.replace(target);
    }
  };

  // During SSR or initial mount before measurement, default to desktop
  const activeMode = device ?? "desktop";

  return (
    <div className="gn-adaptive-root">
      {/* Floating Device Preview Switcher Pill (Hidden in production) */}
      {showSwitcher && showPill && (
        <div className="gn-adaptive-switcher-pill">
          {activeMode === "desktop" ? (
            <button
              type="button"
              className="gn-adaptive-switch-btn"
              onClick={() => {
                setDevice("mobile");
                const url = new URL(window.location.href);
                url.searchParams.set("view", "mobile");
                window.history.replaceState({}, "", url.toString());
              }}
              title="Preview Mobile PWA Screen"
            >
              <Smartphone size={14} style={{ color: "#ff8a50" }} />
              <span>Switch to Mobile PWA</span>
            </button>
          ) : (
            <button
              type="button"
              className="gn-adaptive-switch-btn"
              onClick={() => {
                setDevice("desktop");
                const url = new URL(window.location.href);
                url.searchParams.set("view", "desktop");
                window.history.replaceState({}, "", url.toString());
              }}
              title="Preview Desktop Screen"
            >
              <Monitor size={14} style={{ color: "#60a5fa" }} />
              <span>Switch to Desktop Version</span>
            </button>
          )}
        </div>
      )}

      {activeMode === "desktop" ? (
        <main className="gn-desktop-view-wrapper">
          <PraisedDesktopFlow
            categories={categories}
            creators={creators}
            initialUsername={initialUsername}
            initialName={initialName}
            initialAvatarUrl={initialAvatarUrl}
            showPreviewBar={showPreviewBar}
            onComplete={handleLaunch}
            isSubmitting={isSubmitting}
            submitError={submitError}
          />
        </main>
      ) : (
        <main className="gn-pure-mobile-root">
          <TempOnboardingFlow
            categories={categories}
            creators={creators}
            initialUsername={initialUsername}
            initialName={initialName}
            initialAvatarUrl={initialAvatarUrl}
            showPreviewBar={showPreviewBar}
            onComplete={handleLaunch}
            isSubmitting={isSubmitting}
            submitError={submitError}
          />
        </main>
      )}
    </div>
  );
}
