"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

/**
 * Instant navigation feedback: a thin orange progress bar at the top edge
 * that appears the moment an in-app link is tapped (before any server
 * round-trip), and clears on the next paint of the new route. This replaces
 * the old freeze-then-flash feel of tab switches with immediate feedback,
 * matching what TikTok/Instagram do during route transitions.
 */
export function RouteTransition() {
  const pathname = usePathname() ?? "";
  const [visible, setVisible] = useState(false);

  // Show the bar on link taps that change the route.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const anchor = (e.target as HTMLElement | null)?.closest?.("a");
      if (!anchor) return;
      const href = anchor.getAttribute("href");
      if (!href || !href.startsWith("/")) return;
      const target = href.split("?")[0].replace(/\/+$/, "") || "/";
      const current = pathname.split("?")[0].replace(/\/+$/, "") || "/";
      if (target === current) return;
      setVisible(true);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [pathname]);

  // Clear as soon as the new route's DOM commits (double rAF = painted).
  useEffect(() => {
    if (!visible) return;
    let cleared = false;
    let timeout: ReturnType<typeof setTimeout> | null = null;
    const clear = () => {
      if (cleared) return;
      cleared = true;
      setVisible(false);
    };
    const raf1 = requestAnimationFrame(() => {
      requestAnimationFrame(clear);
    });
    // Safety: never show longer than 1.2s (e.g. navigation cancelled).
    timeout = setTimeout(clear, 1200);
    return () => {
      cancelAnimationFrame(raf1);
      if (timeout) clearTimeout(timeout);
    };
  }, [visible, pathname]);

  if (!visible) return null;

  return (
    <div className="route-transition" aria-hidden>
      <div className="route-transition-bar" />
    </div>
  );
}
