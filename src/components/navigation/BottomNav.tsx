"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Search, Plus, Bell, User, Bookmark } from "lucide-react";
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

function BrandMark() {
  return (
    <svg width="26" height="26" viewBox="0 0 48 48" fill="none" aria-hidden>
      <rect x="2" y="2" width="44" height="44" rx="12" fill="#FF6A00" />
      <path
        d="M31 17.5c-1.6-1.7-4-2.5-6.8-2.5-5 0-8.2 2.6-8.2 6.4 0 3.5 2.7 5.1 7.3 6.1 3.6.8 4.7 1.4 4.7 2.7 0 1.4-1.5 2.3-4.2 2.3-2.9 0-5.3-1-6.9-2.7L14 33c2 2.3 5.2 3.5 9 3.5 5.4 0 8.7-2.6 8.7-6.6 0-3.6-2.7-5.2-7.6-6.2-3.4-.7-4.4-1.3-4.4-2.5 0-1.3 1.4-2.1 3.9-2.1 2.5 0 4.6.8 6 2.3l1.4-3.9Z"
        fill="#FFFFFF"
      />
    </svg>
  );
}

export function SideNav() {
  const pathname = usePathname();
  const { count: unreadCount } = useUnreadCount();
  return (
    <nav className="sh-sidenav" aria-label="Primary">
      <Link href="/feed" className="sh-sidenav-brand" aria-label="Getnayi home">
        <BrandMark />
        <span className="sh-sidenav-brandText">Getnayi</span>
      </Link>
      <ul className="sh-sidenav-list">
        {items.map(({ href, label, icon: Icon, primary }) => {
          if (primary) return null;
          const active = pathname === href || pathname.startsWith(href + "/");
          return (
            <li key={href} className="sh-sidenav-li">
              <Link
                href={href}
                prefetch={!active}
                className={active ? "sh-sidenav-link active" : "sh-sidenav-link"}
                aria-current={active ? "page" : undefined}
              >
                <Icon size={20} strokeWidth={active ? 2 : 1.75} />
                {label}
                {label === "Activity" && unreadCount > 0 && (
                  <span className="sh-sidenav-badge">{unreadCount > 99 ? "99+" : unreadCount}</span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
      <div className="sh-sidenav-spacer" />
      <Link href="/upload" className="sh-sidenav-create">
        <Plus size={17} strokeWidth={2.4} style={{ marginRight: 7 }} />
        Create
      </Link>
      <div className="sh-sidenav-foot">
        <Link href="/saved" className="sh-sidenav-footLink">
          <Bookmark size={18} strokeWidth={1.75} />
          Saved
        </Link>
      </div>
    </nav>
  );
}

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
