"use client";
import { useEffect, useState } from "react";

const ORBS = [
  { left: "-18%", top: "6%", size: 320, color: "#FF6A00", opacity: 0.26, delay: "0ms" },
  { left: "62%", top: "-8%", size: 260, color: "#FE2C55", opacity: 0.15, delay: "140ms" },
  { left: "-12%", bottom: "10%", size: 280, color: "#7A4B2A", opacity: 0.2, delay: "90ms" },
  { left: "58%", bottom: "-6%", size: 300, color: "#FF6A00", opacity: 0.13, delay: "200ms" },
  { left: "28%", bottom: "22%", size: 180, color: "#D7D9DE", opacity: 0.06, delay: "260ms" },
];

export function SplashScreen() {
  const [visible, setVisible] = useState(true);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const splashShown = sessionStorage.getItem("getnayi:splash-shown");
    if (splashShown) {
      setVisible(false);
      return;
    }
    const dismiss = () => {
      if (reduce) {
        setVisible(false);
        sessionStorage.setItem("getnayi:splash-shown", "1");
        return;
      }
      setFading(true);
      setTimeout(() => {
        setVisible(false);
        sessionStorage.setItem("getnayi:splash-shown", "1");
      }, 420);
    };
    const t = setTimeout(dismiss, 1400);
    const onReady = () => {
      if (document.readyState === "complete") dismiss();
    };
    if (document.readyState === "complete") {
      // already complete, keep the composed minimum
    } else {
      window.addEventListener("load", onReady, { once: true });
    }
    return () => {
      clearTimeout(t);
      window.removeEventListener("load", onReady);
    };
  }, []);

  if (!visible) return null;

  return (
    <div
      aria-hidden="true"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 18,
        background: "#000000",
        overflow: "hidden",
        opacity: fading ? 0 : 1,
        transition: fading ? "opacity 420ms ease" : undefined,
        pointerEvents: fading ? "none" : "auto",
      }}
    >
      {/* ambient product-color field */}
      {ORBS.map((o, i) => (
        <span
          key={i}
          style={{
            position: "absolute",
            left: o.left,
            ...(o.top ? { top: o.top } : { bottom: o.bottom }),
            width: o.size,
            height: o.size,
            borderRadius: "50%",
            background: o.color,
            opacity: o.opacity,
            filter: "blur(90px)",
            animation: `gn-splash-orb 900ms cubic-bezier(0.16,1,0.3,1) ${o.delay} both`,
          }}
        />
      ))}

      <div
        style={{
          width: 96,
          height: 96,
          display: "grid",
          placeItems: "center",
          animation: "gn-splash-pop 700ms cubic-bezier(0.34,1.56,0.64,1) 100ms both",
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/brand/getnayi-mark.svg"
          alt=""
          width={96}
          height={96}
          style={{ width: 96, height: 96, display: "block" }}
        />
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 6,
          animation: "gn-splash-rise 640ms cubic-bezier(0.16,1,0.3,1) 260ms both",
        }}
      >
        <span
          style={{
            fontFamily: "var(--font-geist-sans), ui-sans-serif, system-ui",
            fontSize: 24,
            fontWeight: 700,
            letterSpacing: "-0.03em",
            color: "#FFFFFF",
            lineHeight: 1,
          }}
        >
          Getnayi
        </span>
        <span
          style={{
            fontSize: 11,
            fontWeight: 500,
            letterSpacing: "0.14em",
            textTransform: "uppercase",
            color: "rgba(255,255,255,0.42)",
          }}
        >
          Discover · Learn · Shop
        </span>
      </div>
      <div
        aria-hidden
        style={{
          position: "absolute",
          left: "50%",
          bottom: "max(28px, env(safe-area-inset-bottom))",
          transform: "translateX(-50%)",
          width: 120,
          height: 3,
          borderRadius: 999,
          background: "rgba(255,255,255,0.14)",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            height: "100%",
            width: "100%",
            background: "#FF6A00",
            borderRadius: 999,
            transformOrigin: "left center",
            animation: "gn-splash-bar 1100ms cubic-bezier(0.65,0,0.35,1) both",
          }}
        />
      </div>
      <style>{`@keyframes gn-splash-pop { from { opacity:0; transform: scale(0.5) rotate(-8deg)} 60% { opacity:1; transform: scale(1.06) rotate(0)} to { opacity:1; transform: scale(1) rotate(0)} } @keyframes gn-splash-rise { from { opacity:0; transform: translateY(10px)} to {opacity:1; transform: translateY(0)} } @keyframes gn-splash-orb { from { opacity:0; transform: scale(0.6)} to {opacity:1; transform: scale(1)} } @keyframes gn-splash-bar { from { transform: scaleX(0)} to {transform: scaleX(1)} } @media (prefers-reduced-motion: reduce){ div[aria-hidden] > div, span, img { animation: none !important } }`}</style>
    </div>
  );
}
