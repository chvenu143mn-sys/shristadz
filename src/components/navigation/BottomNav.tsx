"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Search, Tag, Bell, User, Bookmark } from "lucide-react";
import { useUnreadCount } from "@/hooks";
import { useContent } from "@/lib/use-content";
import { haptics } from "@/lib/haptics";
import "@/features/shell/shell.css";
import "@/features/native/native.css";
import { colors } from "@/design-system";

function useNavLabels() {
  const { entries: t } = useContent({
    "nav.home": "Home",
    "nav.discover": "Discover",
    "nav.deals": "Deals",
    "nav.activity": "Activity",
    "nav.profile": "Profile",
    "nav.saved": "Saved",
  });
  return [
    { href: "/feed", label: t["nav.home"], icon: Home },
    { href: "/discover", label: t["nav.discover"], icon: Search },
    { href: "/deals", label: t["nav.deals"], icon: Tag, primary: true },
    { href: "/activity", label: t["nav.activity"], icon: Bell },
    { href: "/profile", label: t["nav.profile"], icon: User },
  ];
}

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
      <rect x="2" y="2" width="44" height="44" rx="12" fill={colors.accent} />
      <path
        d="M31 17.5c-1.6-1.7-4-2.5-6.8-2.5-5 0-8.2 2.6-8.2 6.4 0 3.5 2.7 5.1 7.3 6.1 3.6.8 4.7 1.4 4.7 2.7 0 1.4-1.5 2.3-4.2 2.3-2.9 0-5.3-1-6.9-2.7L14 33c2 2.3 5.2 3.5 9 3.5 5.4 0 8.7-2.6 8.7-6.6 0-3.6-2.7-5.2-7.6-6.2-3.4-.7-4.4-1.3-4.4-2.5 0-1.3 1.4-2.1 3.9-2.1 2.5 0 4.6.8 6 2.3l1.4-3.9Z"
        fill={colors.ink}
      />
    </svg>
  );
}

export function SideNav() {
  const pathname = usePathname();
  const { count: unreadCount } = useUnreadCount();
  const items = useNavLabels();
  const { entries: t } = useContent({
    "nav.deals": "Deals",
    "nav.saved": "Saved",
  });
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
                {href === "/activity" && unreadCount > 0 && (
                  <span className="sh-sidenav-badge">{unreadCount > 99 ? "99+" : unreadCount}</span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
      <div className="sh-sidenav-spacer" />
      <Link href="/deals" className="sh-sidenav-cta" onClick={() => haptics.toggle()}>
        <Tag size={17} strokeWidth={2.4} style={{ marginRight: 7 }} />
        {t["nav.deals"]}
      </Link>
      <div className="sh-sidenav-foot">
        <Link href="/saved" className="sh-sidenav-footLink">
          <Bookmark size={18} strokeWidth={1.75} />
          {t["nav.saved"]}
        </Link>
      </div>
    </nav>
  );
}

export function BottomNav() {
  const pathname = usePathname();
  const { count: unreadCount } = useUnreadCount();
  const items = useNavLabels();
  return (
    <nav className="sh-nav" aria-label="Primary">
      <ul className="sh-nav-list">
        {items.map(({ href, label, icon: Icon, primary }) => {
          const active = isActive(pathname, href);
          if (primary) {
            return (
              <li key={href} className="sh-nav-li sh-nav-li--primary">
                <Link
                  href={href}
                  className="sh-nav-cta ntv-pressable"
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
                {href === "/activity" && unreadCount > 0 && (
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
