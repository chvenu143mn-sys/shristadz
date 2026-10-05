"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Search, Plus, Bell, User, Bookmark } from "lucide-react";
import { useUnreadCount, useFlowRole } from "@/hooks";
import { isCreatorRole } from "@/lib/flow/state";
import { haptics } from "@/lib/haptics";
import "@/features/shell/shell.css";
import "@/features/feednext/feednext.css";
import "@/features/native/native.css";

const items = [
  { href: "/feed", label: "Home", icon: Home },
  { href: "/discover", label: "Discover", icon: Search },
  { href: "/upload", label: "Create", icon: Plus, primary: true },
  { href: "/saved", label: "Saved", icon: Bookmark },
  { href: "/activity", label: "Activity", icon: Bell },
  { href: "/profile", label: "Profile", icon: User },
];

// Profile-shaped pages (/u/[username], /creator/[id]) highlight Profile so
// the user never sits on a profile page with no tab lit.
const ACTIVE_ALIASES: Record<string, string> = {
  "/u": "/profile",
  "/creator": "/profile",
};

function isActive(pathname: string, href: string): boolean {
  const target = ACTIVE_ALIASES[href] ?? href;
  if (pathname === target || pathname.startsWith(target + "/")) return true;
  return Object.entries(ACTIVE_ALIASES).some(
    ([prefix, canonical]) => pathname.startsWith(prefix + "/") && canonical === href
  );
}

function BrandMark() {
  return (
    <svg width="26" height="26" viewBox="0 0 48 48" fill="none" aria-hidden>
      <rect x="2" y="2" width="44" height="44" rx="12" fill="#E8491D" />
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
  const { role } = useFlowRole();
  const canCreate = isCreatorRole(role);
  return (
    <nav className="sh-sidenav" aria-label="Primary">
      <Link href="/feed" className="sh-sidenav-brand" aria-label="Getnayi home">
        <BrandMark />
        <span className="sh-sidenav-brandText">Getnayi</span>
      </Link>
      <ul className="sh-sidenav-list">
        {items.map(({ href, label, icon: Icon, primary }) => {
          if (primary) return null;
          const active = isActive(pathname, href);
          return (
            <li key={href} className="sh-sidenav-li">
              <Link
                href={href}
                prefetch={!active}
                className={active ? "sh-sidenav-link active" : "sh-sidenav-link"}
                aria-current={active ? "page" : undefined}
                onClick={() => haptics.select()}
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
      {canCreate && (
        <Link href="/upload" className="sh-sidenav-create" onClick={() => haptics.toggle()}>
          <Plus size={17} strokeWidth={2.4} style={{ marginRight: 7 }} />
          Create
        </Link>
      )}
      <div className="sh-sidenav-foot">
        <Link href="/saved" className="sh-sidenav-footLink">
          <Bookmark size={18} strokeWidth={1.75} />
          Saved
        </Link>
      </div>
    </nav>
  );
}

export function BottomNav({ variant: _variant = "shell", safeBottom: _safeBottom }: { variant?: "shell" | "feed"; safeBottom?: number }) {
  const pathname = usePathname();
  const { count: unreadCount } = useUnreadCount();
  const { role } = useFlowRole();
  const canCreate = isCreatorRole(role);
  return (
    <nav className="sh-nav" aria-label="Primary">
      <ul className="sh-nav-list">
        {items.map(({ href, label, icon: Icon, primary }) => {
          const active = isActive(pathname, href);
          if (primary) {
            if (!canCreate) return null;
            return (
              <li key={href} className="sh-nav-li sh-nav-li--primary">
                <Link
                  href={href}
                  className="sh-nav-create ntv-pressable"
                  aria-label={label}
                  title={label}
                  onClick={() => haptics.toggle()}
                >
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
                className={active ? "sh-nav-link active ntv-pressable-sm ntv-pressable" : "sh-nav-link ntv-pressable-sm ntv-pressable"}
                aria-current={active ? "page" : undefined}
                title={label}
                onClick={() => haptics.select()}
              >
                <span key={active ? "on" : "off"} className={active ? "ntv-pop inline-flex" : "inline-flex"}>
                  <Icon size={22} strokeWidth={active ? 2 : 1.75} style={{ color: active ? "var(--sh-ink)" : "var(--sh-ink2)" }} />
                </span>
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
