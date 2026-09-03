"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { BottomNav } from "@/components/navigation/BottomNav";

/**
 * Persistent navigation chrome: renders the bottom nav ONCE for every app
 * route (/feed included) so switching tabs never unmounts/remounts the nav.
 * Hidden on routes that manage their own chrome (auth pages, video detail,
 * comments) and on PWA share routes.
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

  if (hidden) return null;

  return (
    <div className="chrome-bottom">
      <BottomNav variant="shell" safeBottom={safeBottom} />
    </div>
  );
}
