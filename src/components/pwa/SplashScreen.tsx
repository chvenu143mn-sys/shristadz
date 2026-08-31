"use client";
import { useEffect, useState } from "react";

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
    const t = setTimeout(dismiss, 700);
    const onReady = () => {
      if (document.readyState === "complete") dismiss();
    };
    if (document.readyState === "complete") {
      // already complete, keep minimal 400ms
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
        opacity: fading ? 0 : 1,
        transition: fading ? "opacity 420ms ease" : undefined,
        pointerEvents: fading ? "none" : "auto",
      }}
    >
      <div
        style={{
          width: 84,
          height: 84,
          display: "grid",
          placeItems: "center",
          animation: "gn-splash-in 560ms cubic-bezier(0.16,1,0.3,1) both",
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/brand/getnayi-mark.svg"
          alt=""
          width={84}
          height={84}
          style={{ width: 84, height: 84, display: "block" }}
        />
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 6,
          animation: "gn-splash-fade 560ms ease 120ms both",
        }}
      >
        <span
          style={{
            fontFamily: "var(--font-geist-sans), ui-sans-serif, system-ui",
            fontSize: 22,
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
          width: 36,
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
            animation: "gn-splash-bar 700ms cubic-bezier(0.65,0,0.35,1) both",
          }}
        />
      </div>
      <style>{`@keyframes gn-splash-in { from { opacity:0; transform: scale(0.96) translateY(4px)} to {opacity:1; transform: scale(1) translateY(0)} } @keyframes gn-splash-fade { from { opacity:0; transform: translateY(4px)} to {opacity:1; transform: translateY(0)} } @keyframes gn-splash-bar { from { transform: scaleX(0)} to {transform: scaleX(1)} } @media (prefers-reduced-motion: reduce){ div[aria-hidden] > div, span, img { animation: none !important } }`}</style>
    </div>
  );
}
