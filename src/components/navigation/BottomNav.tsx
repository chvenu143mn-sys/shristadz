"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Search, Plus, Bell, User } from "lucide-react";
import { useUnreadCount } from "@/hooks";
import "@/features/shell/shell.css";
import "@/features/feednext/feednext.css";

const items = [
  { href: "/feed", label: "Home", icon: Home },
  { href: "/discover", label: "Discover", icon: Search },
  { href: "/upload", label: "Create", icon: Plus, primary: true },
  { href: "/activity", label: "Activity", icon: Bell },
  { href: "/profile", label: "Profile", icon: User },
];

export function BottomNav({ variant = "shell", safeBottom }: { variant?: "shell" | "feed"; safeBottom?: number }) {
  const pathname = usePathname();
  const { count: unreadCount } = useUnreadCount();
  const isFeedVariant = variant === "feed";
  if (isFeedVariant) {
    const height = safeBottom != null ? 42 + safeBottom : undefined;
    return (
      <nav className="fn-nav" style={height ? { height, paddingBottom: safeBottom } : undefined} aria-label="Primary">
        <Link href="/feed" className="fn-nav-item active" aria-current="page">
          <Home size={20} strokeWidth={2} />
          <span className="fn-nav-label">Home</span>
        </Link>
        <Link href="/discover" className="fn-nav-item">
          <Search size={20} strokeWidth={1.75} />
          <span className="fn-nav-label">Discover</span>
        </Link>
        <span className="fn-nav-create">
          <Link href="/upload" className="fn-nav-create-btn" aria-label="Upload video">
            <Plus size={16} strokeWidth={2.2} />
          </Link>
        </span>
        <Link href="/activity" className="fn-nav-item">
          <Bell size={20} strokeWidth={1.75} />
          <span className="fn-nav-label">Activity</span>
        </Link>
        <Link href="/profile" className="fn-nav-item">
          <User size={20} strokeWidth={1.75} />
          <span className="fn-nav-label">Profile</span>
        </Link>
      </nav>
    );
  }


  return (
    <nav className="sh-nav" aria-label="Primary">
      <ul className="sh-nav-list">
        {items.map(({ href, label, icon: Icon, primary }) => {
          const active = pathname === href || pathname.startsWith(href + "/");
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
                {label === "Activity" && unreadCount > 0 && (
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
