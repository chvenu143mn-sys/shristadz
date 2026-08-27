"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Home, Search, Plus, Bell, User } from "lucide-react";
import { useUnreadCount } from "@/hooks";
import "@/features/shell/shell.css";

const items = [
  { href: "/feed", label: "Home", icon: Home },
  { href: "/discover", label: "Discover", icon: Search },
  { href: "/upload", label: "Create", icon: Plus, primary: true },
  { href: "/activity", label: "Activity", icon: Bell },
  { href: "/profile", label: "Profile", icon: User },
];

export function BottomNav() {
  const pathname = usePathname();
  const { count: unreadCount } = useUnreadCount();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  return (
    <nav className="sh-nav" aria-label="Primary" suppressHydrationWarning>
      <ul className="sh-nav-list">
        {items.map(({ href, label, icon: Icon, primary }) => {
          const active = mounted && (pathname === href || pathname.startsWith(href + "/"));
          if (primary) {
            return (
              <li key={href} className="sh-nav-li sh-nav-li--primary">
                <Link href={href} className="sh-nav-create" aria-label={label}>
                  <Icon size={24} strokeWidth={2} />
                </Link>
              </li>
            );
          }
          return (
            <li key={href} className="sh-nav-li">
              <Link
                href={href}
                prefetch={!active}
                className={active ? "sh-nav-link active" : "sh-nav-link"}
                aria-current={active ? "page" : undefined}
              >
                <Icon size={22} strokeWidth={active ? 2 : 1.75} style={{ color: active ? "var(--sh-ink)" : "var(--sh-ink2)" }} />
                {label === "Activity" && mounted && unreadCount > 0 && (
                  <span className="sh-nav-badge">{unreadCount > 99 ? "99+" : unreadCount}</span>
                )}
                <span className="sh-nav-label" style={{ color: active ? "var(--sh-ink)" : "var(--sh-ink2)" }}>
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
