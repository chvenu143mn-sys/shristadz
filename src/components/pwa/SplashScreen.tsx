"use client";

/**
 * Getnayi Official Splash Screen — Variant 1: Master Brand Mark (Mobile & Desktop)
 * Features:
 * - Authentic vector curved 'g' ribbon from public/brand/splash-master.svg
 * - Signature #FF5A3D coral dot with specular bloom glow filter
 * - Bold 'Getnayi' wordmark with tracked uppercase 'DISCOVER · LEARN · SHOP'
 * - Ambient radial glow & safe-area responsive filament progress bar
 * - Touch-safe (pointer-events: none) and session-guarded (getnayi:splash-shown)
 */

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { colors, zIndex } from "@/design-system";

export function SplashScreen() {
  const pathname = usePathname();
  const onFeed = pathname === "/" || pathname === "/feed";
  const [mounted, setMounted] = useState(false);
  const [visible, setVisible] = useState(true);
  const [fading, setFading] = useState(false);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    setMounted(true);
    if (onFeed) {
      sessionStorage.setItem("getnayi:splash-shown", "1");
      setVisible(false);
      return;
    }
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const splashShown = sessionStorage.getItem("getnayi:splash-shown");
    if (splashShown) {
      setVisible(false);
      return;
    }

    const FLOOR_MS = 250;
    const CAP_MS = 900;
    const startedAt = Date.now();
    let done = false;
    let loadTimer: number | undefined;

    // Smooth filament progress animation
    const interval = window.setInterval(() => {
      const elapsed = Date.now() - startedAt;
      const pct = Math.min(100, Math.round((elapsed / CAP_MS) * 100));
      setProgress(pct);
      if (pct >= 100) window.clearInterval(interval);
    }, 25);

    const dismiss = () => {
      if (done) return;
      done = true;
      window.clearInterval(interval);
      setProgress(100);

      if (reduce) {
        setVisible(false);
        sessionStorage.setItem("getnayi:splash-shown", "1");
        return;
      }

      setFading(true);
      setTimeout(() => {
        setVisible(false);
        sessionStorage.setItem("getnayi:splash-shown", "1");
      }, 300);
    };

    const floorTimer = window.setTimeout(() => {
      if (document.readyState === "complete") dismiss();
    }, FLOOR_MS);
    const capTimer = window.setTimeout(dismiss, CAP_MS);

    const onReady = () => {
      const remaining = FLOOR_MS - (Date.now() - startedAt);
      if (remaining <= 0) dismiss();
      else loadTimer = window.setTimeout(dismiss, remaining);
    };

    if (document.readyState !== "complete") {
      window.addEventListener("load", onReady, { once: true });
    }

    return () => {
      window.clearInterval(interval);
      window.clearTimeout(floorTimer);
      window.clearTimeout(capTimer);
      if (loadTimer !== undefined) window.clearTimeout(loadTimer);
      window.removeEventListener("load", onReady);
    };
  }, [onFeed]);

  if (!mounted || !visible) return null;

  return (
    <div
      aria-hidden="true"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: zIndex.critical,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        background: colors.bg,
        overflow: "hidden",
        opacity: fading ? 0 : 1,
        transition: fading ? "opacity 300ms cubic-bezier(0.16, 1, 0.3, 1)" : undefined,
        pointerEvents: "none",
        userSelect: "none",
        WebkitUserSelect: "none",
      }}
    >
      {/* Subtle cinematic ambient illumination */}
      <div
        style={{
          position: "absolute",
          top: "50%",
          left: "50%",
          transform: "translate(-50%, -50%)",
          width: "480px",
          height: "480px",
          borderRadius: "50%",
          background: "radial-gradient(circle, color-mix(in srgb, var(--color-accent) 16%, transparent) 0%, color-mix(in srgb, var(--color-accent) 3%, transparent) 55%, transparent 70%)",
          filter: "blur(80px)",
          pointerEvents: "none",
        }}
      />

      {/* ================= MASTER BRAND MARK LOCKUP ================= */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: "24px",
          zIndex: 10,
        }}
      >
        {/* Authentic Getnayi Mark with Pure Glowing Aura */}
        <div
          style={{
            position: "relative",
            display: "grid",
            placeItems: "center",
            width: "128px",
            height: "128px",
            animation: "gn-master-mark-enter 900ms cubic-bezier(0.16, 1, 0.3, 1) both",
          }}
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="146.94 69.67 454.25 454.25"
            width="128"
            height="128"
            style={{
              display: "block",
              width: "128px",
              height: "128px",
              maxWidth: "128px",
              maxHeight: "128px",
              overflow: "visible",
              filter: "drop-shadow(0 0 20px color-mix(in srgb, var(--color-ink) 12%, transparent)) drop-shadow(0 0 45px color-mix(in srgb, var(--color-accent) 30%, transparent))",
            }}
          >
            <defs>
              <filter id="gnDotGlowProd" x="-50%" y="-50%" width="200%" height="200%">
                <feGaussianBlur in="SourceGraphic" stdDeviation="6" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>
            <g>
              {/* The continuous curved 'g' ribbon */}
              <path
                fill={colors.ink}
                fillRule="evenodd"
                d="M220 226A132 132 0 1 0 484 226A132 132 0 1 0 220 226ZM276 226A76 76 0 1 1 428 226A76 76 0 1 1 276 226Z"
              />
              <path fill={colors.ink} d="M428 226H484V400H428Z" />
              <path
                fill={colors.ink}
                d="M484 400A90 90 0 0 1 319.39 450.33L365.81 419.01A34 34 0 0 0 428 400Z"
              />
              {/* Signature luminous vermillion dot with bloom */}
              <circle cx="500.12" cy="471.58" r="28" fill={colors.accent} filter="url(#gnDotGlowProd)" />
            </g>
          </svg>
        </div>

        {/* Authentic Wordmark & Tracked Subtitle */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: "10px",
            animation: "gn-master-text-rise 800ms cubic-bezier(0.16, 1, 0.3, 1) 200ms both",
          }}
        >
          <span
            style={{
              fontFamily: "var(--font-geist-sans), ui-sans-serif, system-ui, -apple-system, sans-serif",
              fontSize: "36px",
              fontWeight: 800,
              letterSpacing: "-0.02em",
              color: colors.ink,
              lineHeight: 1,
            }}
          >
            Getnayi
          </span>
          <span
            style={{
              fontFamily: "var(--font-geist-sans), ui-sans-serif, system-ui, -apple-system, sans-serif",
              fontSize: "11px",
              fontWeight: 600,
              letterSpacing: "0.36em",
              textTransform: "uppercase",
              color: "var(--color-ink3)",
              paddingLeft: "0.36em",
            }}
          >
            DISCOVER · LEARN · SHOP
          </span>
        </div>
      </div>

      {/* ================= BOTTOM FILAMENT PROGRESS BAR ================= */}
      <div
        style={{
          position: "absolute",
          bottom: "max(32px, env(safe-area-inset-bottom))",
          left: "50%",
          transform: "translateX(-50%)",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: "10px",
          width: "160px",
        }}
      >
        <div
          style={{
            width: "100%",
            height: "2px",
            background: "color-mix(in srgb, var(--color-ink) 12%, transparent)",
            borderRadius: "var(--radius-full)",
            overflow: "hidden",
            position: "relative",
          }}
        >
          <div
            style={{
              height: "100%",
              width: `${progress}%`,
              background: `linear-gradient(90deg, ${colors.accent}, ${colors.accentOnDark})`,
              borderRadius: "var(--radius-full)",
              transition: "width 80ms linear",
              boxShadow: "0 0 8px color-mix(in srgb, var(--color-accent) 60%, transparent)",
            }}
          />
        </div>
        <span
          style={{
            fontSize: "10px",
            fontWeight: 600,
            letterSpacing: "0.18em",
            textTransform: "uppercase",
            color: "var(--color-ink4)",
          }}
        >
          {progress < 40 ? "Loading" : progress < 85 ? "Connecting Feed" : "Ready"}
        </span>
      </div>

      <style>{`
        @keyframes gn-master-mark-enter {
          0% { opacity: 0; transform: scale(0.82) translateY(10px); }
          60% { opacity: 1; transform: scale(1.02) translateY(-1px); }
          100% { opacity: 1; transform: scale(1) translateY(0); }
        }
        @keyframes gn-master-text-rise {
          0% { opacity: 0; transform: translateY(12px); }
          100% { opacity: 1; transform: translateY(0); }
        }
        @media (prefers-reduced-motion: reduce) {
          div[aria-hidden] > div { animation: none !important; }
        }
      `}</style>
    </div>
  );
}
