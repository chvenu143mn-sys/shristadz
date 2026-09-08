"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { BottomNav } from "@/components/navigation/BottomNav";

/**
 * Persistent navigation chrome: renders the bottom nav ONCE for every app
 * route (/feed included) so switching tabs never unmounts/remounts the nav.
 * Hidden on routes that manage their own chrome (auth pages, video detail,
 * comments) and on PWA share routes.
 *
 * Publishes its real measured height (incl. safe-area) on <html
 * data-chrome-bottom> so absolutely-positioned surfaces (the video feed
 * dock/nav overlays) can anchor to the ACTUAL nav edge instead of hardcoded
 * CSS insets per device class.
 */

const HIDE_ON = [
  /^\/login/,
  /^\/signup/,
  /^\/forgot-password/,
  /^\/reset-password/,
  /^\/onboarding/,
  /^\/verify-email/,
  /^\/auth\//,
  /^\/admin/,
  /^\/video\//,
  /^\/upload\/share/,
];

export function PersistentChrome() {
  const pathname = usePathname() ?? "/";
  const hidden = HIDE_ON.some((re) => re.test(pathname));
  const [safeBottom, setSafeBottom] = useState<number | undefined>(undefined);

  useEffect(() => {
    const el = document.createElement("div");
    el.style.cssText = "position:fixed;top:0;left:0;width:0;height:0;visibility:hidden;pointer-events:none;padding-bottom:env(safe-area-inset-bottom)";
    document.body.appendChild(el);
    const bottom = parseFloat(getComputedStyle(el).paddingBottom) || 0;
    el.remove();
    if (bottom > 0) setSafeBottom(bottom);
  }, []);

  // Publish measured chrome height for consumers (feed geometry + sheet clears).
  useEffect(() => {
    if (hidden) return;
    const publish = () => {
      // On tablet the nav is a fixed LEFT rail (full-height, zero bottom
      // footprint) — bottom clearance is 0 so feed overlays anchor to the
      // viewport bottom. On phone/desktop measure the real bottom height.
      const vw = window.innerWidth;
      const onTabletRail = vw >= 768 && vw < 1024;
      const h = onTabletRail ? 0 : (() => {
        const el = document.querySelector(".chrome-bottom");
        return el ? Math.round(el.getBoundingClientRect().height) : 0;
      })();
      document.documentElement.dataset.chromeBottom = String(h);
      // CSS var bridge: overlays (install prompt, sheets) clear the real nav.
      document.documentElement.style.setProperty("--chrome-h", `${h}px`);
    };
    publish();
    const t = setTimeout(publish, 300);
    const ro = new MutationObserver(publish);
    const chromeEl = document.querySelector(".chrome-bottom");
    if (chromeEl) ro.observe(chromeEl, { childList: true, subtree: true, attributes: true });
    window.addEventListener("resize", publish);
    return () => {
      clearTimeout(t);
      ro.disconnect();
      window.removeEventListener("resize", publish);
      delete document.documentElement.dataset.chromeBottom;
      document.documentElement.style.removeProperty("--chrome-h");
    };
  }, [hidden]);

  if (hidden) return null;

  return (
    <div className="chrome-bottom">
      <BottomNav variant="shell" safeBottom={safeBottom} />
    </div>
  );
}
