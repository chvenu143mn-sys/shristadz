"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import {
  RotateCcw,
  Smartphone,
  Monitor,
  Zap,
  Sparkles,
  Layers,
  Video,
  ArrowRight,
  CheckCircle2,
} from "lucide-react";

export type SplashVariant = "master" | "icon3d" | "video";
export type SpeedPreset = 800 | 1400 | 2400;

interface TempSplashWorkbenchProps {
  initialDevice?: "mobile" | "desktop";
  initialVariant?: SplashVariant;
  initialDuration?: SpeedPreset;
  initialStage?: "running" | "completed";
}

export function TempSplashWorkbench({
  initialDevice = "desktop",
  initialVariant = "master",
  initialDuration = 1400,
  initialStage = "running",
}: TempSplashWorkbenchProps) {
  // Device & Mode states
  const [deviceMode, setDeviceMode] = useState<"mobile" | "desktop">(initialDevice);
  const [fullscreenMobile, setFullscreenMobile] = useState<boolean>(false);
  const [variant, setVariant] = useState<SplashVariant>(initialVariant);
  const [duration, setDuration] = useState<SpeedPreset>(initialDuration);

  // Animation execution state
  const [isRunning, setIsRunning] = useState<boolean>(initialStage !== "completed");
  const [isFadingOut, setIsFadingOut] = useState<boolean>(false);
  const [isComplete, setIsComplete] = useState<boolean>(initialStage === "completed");
  const [progress, setProgress] = useState<number>(initialStage === "completed" ? 100 : 0);
  const [keyIndex, setKeyIndex] = useState<number>(1);

  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const progressIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const isFirstMount = useRef<boolean>(true);

  // Auto-detect mobile screen on mount
  useEffect(() => {
    if (typeof window !== "undefined") {
      const isMobileViewport = window.innerWidth < 768;
      if (isMobileViewport) {
        setDeviceMode("mobile");
        setFullscreenMobile(true);
      } else if (initialDevice === "mobile") {
        setDeviceMode("mobile");
      } else {
        setDeviceMode("desktop");
      }
    }
  }, [initialDevice]);

  // Main animation runner
  const startSplashSequence = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    if (progressIntervalRef.current) clearInterval(progressIntervalRef.current);

    setIsRunning(true);
    setIsFadingOut(false);
    setIsComplete(false);
    setProgress(0);
    setKeyIndex((prev) => prev + 1);

    const startTime = Date.now();
    const intervalMs = 25;

    progressIntervalRef.current = setInterval(() => {
      const elapsed = Date.now() - startTime;
      const currentPct = Math.min(100, Math.round((elapsed / duration) * 100));
      setProgress(currentPct);

      if (currentPct >= 100) {
        if (progressIntervalRef.current) clearInterval(progressIntervalRef.current);
      }
    }, intervalMs);

    timerRef.current = setTimeout(() => {
      setIsFadingOut(true);

      setTimeout(() => {
        setIsRunning(false);
        setIsComplete(true);
      }, 420);
    }, duration);
  };

  useEffect(() => {
    if (isFirstMount.current) {
      isFirstMount.current = false;
      if (initialStage === "completed") return;
    }
    startSplashSequence();
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      if (progressIntervalRef.current) clearInterval(progressIntervalRef.current);
    };
  }, [variant, duration]);

  const handleReplay = () => {
    startSplashSequence();
  };

  return (
    <div className="gn-splash-root">
      {/* ================= TOP FLOATING CONTROL BAR ================= */}
      <div className="gn-splash-controls-bar">
        {/* Replay Button */}
        <button
          onClick={handleReplay}
          className="gn-splash-pill-btn primary"
          title="Replay Splash Screen Animation"
        >
          <RotateCcw size={13} />
          <span>Replay Splash</span>
        </button>

        <div style={{ width: 1, height: 16, background: "rgba(255,255,255,0.15)" }} />

        {/* Experience Variant Selectors */}
        <button
          onClick={() => setVariant("master")}
          className={`gn-splash-pill-btn ${variant === "master" ? "active" : ""}`}
        >
          <Sparkles size={13} />
          <span>1. Master Brand Mark</span>
        </button>

        <button
          onClick={() => setVariant("icon3d")}
          className={`gn-splash-pill-btn ${variant === "icon3d" ? "active" : ""}`}
        >
          <Layers size={13} />
          <span>2. 3D App Icon Tile</span>
        </button>

        <button
          onClick={() => setVariant("video")}
          className={`gn-splash-pill-btn ${variant === "video" ? "active" : ""}`}
        >
          <Video size={13} />
          <span>3. Video Aperture Stage</span>
        </button>

        <div style={{ width: 1, height: 16, background: "rgba(255,255,255,0.15)" }} />

        {/* Speed / Duration Presets */}
        <button
          onClick={() => setDuration(800)}
          className={`gn-splash-pill-btn ${duration === 800 ? "active" : ""}`}
        >
          <span>800ms</span>
        </button>
        <button
          onClick={() => setDuration(1400)}
          className={`gn-splash-pill-btn ${duration === 1400 ? "active" : ""}`}
        >
          <span>1400ms</span>
        </button>
        <button
          onClick={() => setDuration(2400)}
          className={`gn-splash-pill-btn ${duration === 2400 ? "active" : ""}`}
        >
          <span>2400ms</span>
        </button>

        <div style={{ width: 1, height: 16, background: "rgba(255,255,255,0.15)" }} />

        {/* Viewport Selectors */}
        <button
          onClick={() => {
            setDeviceMode("mobile");
            setFullscreenMobile(false);
          }}
          className={`gn-splash-pill-btn ${deviceMode === "mobile" && !fullscreenMobile ? "active" : ""}`}
        >
          <Smartphone size={13} />
          <span>Phone Frame</span>
        </button>

        <button
          onClick={() => {
            setDeviceMode("mobile");
            setFullscreenMobile(true);
          }}
          className={`gn-splash-pill-btn ${fullscreenMobile ? "active" : ""}`}
        >
          <Zap size={13} />
          <span>PWA Fullscreen</span>
        </button>

        <button
          onClick={() => {
            setDeviceMode("desktop");
            setFullscreenMobile(false);
          }}
          className={`gn-splash-pill-btn ${deviceMode === "desktop" && !fullscreenMobile ? "active" : ""}`}
        >
          <Monitor size={13} />
          <span>Desktop View</span>
        </button>
      </div>

      {/* ================= WORKBENCH PREVIEW STAGE ================= */}
      <div className="gn-splash-stage-wrapper">
        {fullscreenMobile ? (
          /* Fullscreen PWA Container */
          <div className="gn-splash-fullscreen-stage">
            <PremiumSplashSurface
              key={keyIndex}
              variant={variant}
              progress={progress}
              isFadingOut={isFadingOut}
              isComplete={isComplete}
              onReplay={handleReplay}
            />
          </div>
        ) : deviceMode === "mobile" ? (
          /* iPhone 16 Pro Titanium Frame */
          <div className="gn-splash-iphone-frame">
            <div className="gn-splash-dynamic-island" />
            <PremiumSplashSurface
              key={keyIndex}
              variant={variant}
              progress={progress}
              isFadingOut={isFadingOut}
              isComplete={isComplete}
              onReplay={handleReplay}
            />
          </div>
        ) : (
          /* Desktop Studio Browser View */
          <div
            style={{
              width: "100%",
              maxWidth: 1040,
              height: 640,
              borderRadius: 24,
              border: "1px solid rgba(255, 255, 255, 0.12)",
              background: "#000000",
              boxShadow: "0 30px 90px rgba(0, 0, 0, 0.9)",
              position: "relative",
              overflow: "hidden",
              display: "flex",
              flexDirection: "column",
            }}
          >
            {/* Top Mac Window Chrome */}
            <div
              style={{
                height: 38,
                background: "#111318",
                borderBottom: "1px solid rgba(255, 255, 255, 0.08)",
                display: "flex",
                alignItems: "center",
                padding: "0 16px",
                gap: 8,
                zIndex: 20,
              }}
            >
              <div style={{ width: 10, height: 10, borderRadius: "50%", background: "#ff5f56" }} />
              <div style={{ width: 10, height: 10, borderRadius: "50%", background: "#ffbd2e" }} />
              <div style={{ width: 10, height: 10, borderRadius: "50%", background: "#27c93f" }} />
              <div
                style={{
                  margin: "0 auto",
                  background: "rgba(255,255,255,0.06)",
                  padding: "2px 24px",
                  borderRadius: 6,
                  fontSize: 11,
                  color: "rgba(255,255,255,0.5)",
                  letterSpacing: "0.02em",
                }}
              >
                getnayi.com · Official Splash Experience
              </div>
            </div>

            <PremiumSplashSurface
              key={keyIndex}
              variant={variant}
              progress={progress}
              isFadingOut={isFadingOut}
              isComplete={isComplete}
              onReplay={handleReplay}
            />
          </div>
        )}
      </div>
    </div>
  );
}

/* ==========================================================================
   ACTUAL SPLASH SCREEN SURFACE (The Rendered Splash + Destination State)
   ========================================================================== */
interface SurfaceProps {
  variant: SplashVariant;
  progress: number;
  isFadingOut: boolean;
  isComplete: boolean;
  onReplay: () => void;
}

function PremiumSplashSurface({
  variant,
  progress,
  isFadingOut,
  isComplete,
  onReplay,
}: SurfaceProps) {
  // Post-Splash Complete State
  if (isComplete) {
    return (
      <div className="gn-splash-destination-preview">
        <div className="gn-splash-dest-card">
          <div
            style={{
              width: 58,
              height: 58,
              borderRadius: "50%",
              background: "rgba(48, 164, 108, 0.15)",
              border: "1px solid rgba(48, 164, 108, 0.4)",
              display: "grid",
              placeItems: "center",
              color: "#30A46C",
            }}
          >
            <CheckCircle2 size={32} />
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <h3 style={{ fontSize: 20, fontWeight: 700, color: "#ffffff", margin: 0 }}>
              Splash Complete!
            </h3>
            <p style={{ fontSize: 13, color: "rgba(255,255,255,0.6)", margin: 0 }}>
              Seamlessly navigated into the Getnayi Discovery Feed.
            </p>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 10, width: "100%" }}>
            <button
              onClick={onReplay}
              style={{
                width: "100%",
                padding: "12px",
                borderRadius: 12,
                background: "#E8491D",
                color: "#ffffff",
                border: "none",
                fontWeight: 600,
                fontSize: 14,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
                boxShadow: "0 4px 16px rgba(232, 73, 29, 0.4)",
              }}
            >
              <RotateCcw size={16} />
              <span>Replay This Splash</span>
            </button>

            <Link
              href="/temp-onboarding"
              style={{
                width: "100%",
                padding: "12px",
                borderRadius: 12,
                background: "rgba(255,255,255,0.06)",
                border: "1px solid rgba(255,255,255,0.12)",
                color: "#ffffff",
                fontWeight: 600,
                fontSize: 13,
                textAlign: "center",
                textDecoration: "none",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
              }}
            >
              <span>Explore Onboarding Flow</span>
              <ArrowRight size={14} />
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // Active splash presentation
  return (
    <div
      className="gn-splash-screen"
      style={{
        opacity: isFadingOut ? 0 : 1,
        transition: "opacity 420ms cubic-bezier(0.16, 1, 0.3, 1)",
      }}
    >
      {/* Subtle cinematic ambient illumination */}
      <div className="gn-premium-ambient-glow" />

      {/* ================= 1. MASTER BRAND MARK (FLOATING PURE LOGO) ================= */}
      {variant === "master" && (
        <div className="gn-master-brand-hero">
          {/* Authentic Getnayi Mark with Pure Glowing Aura */}
          <div className="gn-master-mark-stage">
            <RealGetnayiMark width={130} height={130} />
          </div>

          {/* Authentic Wordmark & Tracked Subtitle */}
          <div className="gn-master-wordmark-wrap">
            <span className="gn-master-wordmark-text">Getnayi</span>
            <span className="gn-master-subtitle-text">DISCOVER · LEARN · SHOP</span>
          </div>
        </div>
      )}

      {/* ================= 2. 3D APPLE-STYLE APP ICON TILE ================= */}
      {variant === "icon3d" && (
        <div className="gn-app-icon-tile-wrap">
          <div className="gn-3d-app-icon-tile">
            <div className="gn-3d-icon-shimmer" />
            {/* Real Mark inside Glass Tile */}
            <RealGetnayiMark width={74} height={74} />
          </div>

          <div style={{ textAlign: "center", display: "flex", flexDirection: "column", gap: 6 }}>
            <span style={{ fontSize: 26, fontWeight: 800, color: "#ffffff", letterSpacing: "-0.03em" }}>
              Getnayi
            </span>
            <span
              style={{
                fontSize: 12,
                fontWeight: 600,
                color: "#E8491D",
                letterSpacing: "0.1em",
                textTransform: "uppercase",
              }}
            >
              Video-First Social Commerce
            </span>
          </div>
        </div>
      )}

      {/* ================= 3. CINEMATIC CREATOR APERTURE STAGE ================= */}
      {variant === "video" && (
        <div className="gn-creator-aperture-stage">
          <div className="gn-916-aperture-box">
            {/* Top Soundwave Equalizer */}
            <div className="gn-aperture-eq-row">
              <div className="gn-aperture-eq-bar" />
              <div className="gn-aperture-eq-bar" />
              <div className="gn-aperture-eq-bar" />
              <div className="gn-aperture-eq-bar" />
              <div className="gn-aperture-eq-bar" />
            </div>

            {/* Real Brand Mark */}
            <RealGetnayiMark width={96} height={96} />

            <div style={{ textAlign: "center", padding: "0 12px" }}>
              <div style={{ fontSize: 18, fontWeight: 800, color: "#ffffff", letterSpacing: "-0.02em" }}>
                Getnayi
              </div>
              <div
                style={{
                  fontSize: 10,
                  fontWeight: 600,
                  color: "rgba(255,255,255,0.5)",
                  letterSpacing: "0.12em",
                  textTransform: "uppercase",
                  marginTop: 4,
                }}
              >
                Curated Creator Feed
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= BOTTOM FILAMENT PROGRESS BAR ================= */}
      <div className="gn-splash-bottom-filament">
        <div className="gn-filament-track">
          <div className="gn-filament-progress" style={{ transform: `scaleX(${progress / 100})`, width: "100%" }} />
        </div>
        <div className="gn-filament-status">
          {progress < 35 && "Loading"}
          {progress >= 35 && progress < 80 && "Connecting Feed"}
          {progress >= 80 && "Ready"}
        </div>
      </div>
    </div>
  );
}

/* ==========================================================================
   PURE VECTOR REAL GETNAYI BRAND MARK COMPONENT
   Strictly adheres to shipped public/brand/splash-master.svg geometry.
   ========================================================================== */
function RealGetnayiMark({ width = 120, height = 120 }: { width?: number; height?: number }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="146.94 69.67 454.25 454.25"
      width={width}
      height={height}
      style={{
        display: "block",
        width: `${width}px`,
        height: `${height}px`,
        maxWidth: `${width}px`,
        maxHeight: `${height}px`,
        overflow: "visible",
      }}
    >
      <defs>
        {/* Specular dot bloom glow */}
        <filter id="gnDotGlow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur in="SourceGraphic" stdDeviation="6" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <g>
        {/* The continuous white curved 'g' ribbon */}
        <path
          fill="#FFFFFF"
          fillRule="evenodd"
          d="M220 226A132 132 0 1 0 484 226A132 132 0 1 0 220 226ZM276 226A76 76 0 1 1 428 226A76 76 0 1 1 276 226Z"
        />
        <path fill="#FFFFFF" d="M428 226H484V400H428Z" />
        <path
          fill="#FFFFFF"
          d="M484 400A90 90 0 0 1 319.39 450.33L365.81 419.01A34 34 0 0 0 428 400Z"
        />
        {/* The signature luminous vermillion dot with bloom */}
        <circle cx="500.12" cy="471.58" r="28" fill="#E8491D" filter="url(#gnDotGlow)" />
      </g>
    </svg>
  );
}
