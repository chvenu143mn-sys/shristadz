"use client";

import React, { useState, useEffect } from "react";
import { Smartphone, Monitor } from "lucide-react";
import TempOnboardingFlow from "./TempOnboardingFlow";
import PraisedDesktopFlow from "./desktop/PraisedDesktopFlow";
import type { CategoryItem, CreatorHighlight } from "./types";
import "./temp-onboarding.css";

type ActiveDevice = "desktop" | "mobile";

export default function ComparisonWorkbench({
  categories = [],
  creators = [],
  initialDevice = "desktop",
}: {
  categories: CategoryItem[];
  creators: CreatorHighlight[];
  initialDevice?: "desktop" | "mobile";
}) {
  const [device, setDevice] = useState<ActiveDevice>(initialDevice);

  useEffect(() => {
    // Check URL query param first (?view=mobile or ?view=desktop)
    const params = new URLSearchParams(window.location.search);
    const viewParam = params.get("view");
    if (viewParam === "mobile" || viewParam === "desktop") {
      setDevice(viewParam);
      return;
    }

    // Default by screen width: mobile devices / mobile Chrome (< 768px) get mobile PWA, desktop gets desktop
    const isMobile = window.innerWidth < 768;
    setDevice(isMobile ? "mobile" : "desktop");

    const handleResize = () => {
      const currentParam = new URLSearchParams(window.location.search).get("view");
      if (!currentParam) {
        setDevice(window.innerWidth < 768 ? "mobile" : "desktop");
      }
    };

    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  // During SSR or initial mount before measurement, default to desktop
  const activeMode = device ?? "desktop";

  return (
    <div className="gn-adaptive-root">
      {/* Floating Device Preview Switcher Pill */}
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

      {activeMode === "desktop" ? (
        <main className="gn-desktop-view-wrapper">
          <PraisedDesktopFlow
            categories={categories}
            creators={creators}
          />
        </main>
      ) : (
        <main className="gn-pure-mobile-root">
          <TempOnboardingFlow
            categories={categories}
            creators={creators}
          />
        </main>
      )}
    </div>
  );
}
