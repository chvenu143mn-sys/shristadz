"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Search, Plus, Bell, User } from "lucide-react";
import { cn } from "@/utils/cn";
import { useEffect, useRef } from "react";

const items = [
  { href: "/feed", label: "Home", icon: Home },
  { href: "/discover", label: "Discover", icon: Search },
  { href: "/upload", label: "Create", icon: Plus, primary: true },
  { href: "/activity", label: "Activity", icon: Bell },
  { href: "/profile", label: "Profile", icon: User },
];

const prefetchHints: Record<string, string[]> = {
  "/feed": ["/discover", "/profile", "/activity"],
  "/discover": ["/feed", "/profile", "/upload"],
  "/upload": ["/feed", "/discover"],
  "/activity": ["/feed", "/discover"],
  "/profile": ["/feed", "/activity"],
};

export function BottomNav() {
  const pathname = usePathname();
  const prefetched = useRef(new Set<string>());

  // Predictive route prefetch: warm likely next destinations on idle
  useEffect(() => {
    const hints = prefetchHints[pathname];
    if (!hints || hints.every((href) => prefetched.current.has(href))) return;

    const idleCallback =
      "requestIdleCallback" in window
        ? (cb: () => void, timeout?: number) =>
            (
              window as unknown as {
                requestIdleCallback: (cb: () => void, opts?: { timeout?: number }) => number;
              }
            ).requestIdleCallback(cb, timeout != null ? { timeout } : undefined)
        : (cb: () => void, timeout?: number) => window.setTimeout(cb, timeout ?? 1);

    const timer = idleCallback(() => {
      hints.forEach((href) => {
        if (!prefetched.current.has(href)) {
          prefetched.current.add(href);
          const link = document.createElement("link");
          link.rel = "prefetch";
          link.href = href;
          link.as = "fetch";
          link.crossOrigin = "anonymous";
          document.head.appendChild(link);
        }
      });
    }, 2000);

    return () => {
      if ("cancelIdleCallback" in window) {
        (window as unknown as { cancelIdleCallback: (id: number) => void }).cancelIdleCallback(timer);
      }
    };
  }, [pathname]);

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 flex justify-center border-t border-line bg-bg md:border-t-0 md:bg-transparent"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      aria-label="Primary"
    >
      <ul className="flex w-full max-w-[480px] items-stretch justify-between px-2 md:h-14 md:items-center md:rounded-full md:border md:border-line md:bg-bg md:mb-3 md:px-4">
        {items.map(({ href, label, icon: Icon, primary }) => {
          const active = pathname === href || pathname.startsWith(href + "/");
          if (primary) {
            return (
              <li key={href} className="flex-1 flex justify-center py-2">
                <Link
                  href={href}
                   className="flex h-[46px] w-[46px] items-center justify-center rounded-rmd bg-accent text-accent-ink transition-transform duration-micro ease-calm active:scale-95"
                  aria-label={label}
                >
                  <Icon size={24} strokeWidth={2} />
                </Link>
              </li>
            );
          }
          return (
            <li key={href} className="flex-1 flex justify-center">
              <Link
                href={href}
                prefetch={!active}
                className="flex w-full flex-col items-center gap-1 py-2.5 transition-colors duration-state ease-calm"
                aria-current={active ? "page" : undefined}
              >
                <Icon
                  size={22}
                  strokeWidth={active ? 2.2 : 1.75}
                  className={cn(
                    "transition-colors duration-state ease-calm",
                    active ? "text-ink" : "text-ink-2"
                  )}
                />
                <span
                  className={cn(
                    "text-[10px] font-semibold leading-none",
                    active ? "text-ink" : "text-ink-2"
                  )}
                >
                  {label}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
