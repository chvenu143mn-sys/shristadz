"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { haptics } from "@/lib/haptics";
import "@/features/native/native.css";

function replayPageEnter(): void {
  if (typeof document === "undefined") return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const els = Array.from(document.querySelectorAll("[data-page-enter]"));
  for (const el of els) {
    el.classList.remove("ntv-page-enter");
    void (el as HTMLElement).offsetWidth;
    el.classList.add("ntv-page-enter");
  }
}

export function RouteTransition() {
  const pathname = usePathname() ?? "";
  const [visible, setVisible] = useState(false);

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
      haptics.select();
      setVisible(true);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [pathname]);

  useEffect(() => {
    replayPageEnter();
  }, [pathname]);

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
