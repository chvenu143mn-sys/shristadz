import { Home, Search, Tag, Bell, User, type LucideIcon } from "lucide-react";

/**
 * Single source of truth for the feed tab set: powers the `FeedTab` type,
 * the TopBar buttons, and the URL-param remap in /feed.
 */
export const FEED_TABS = [
  { id: "for-you", label: "For You" },
  { id: "following", label: "Following" },
] as const;

export type FeedTabId = (typeof FEED_TABS)[number]["id"];

/** URL-param remap: any unknown/absent value resolves to the default tab. */
export function resolveFeedTab(value: string | undefined): FeedTabId {
  return value === "following" ? "following" : "for-you";
}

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

/**
 * Route-kind classifier for chrome: routes that manage their own chrome
 * (auth/credential pages, video detail, comments, PWA share).
 */
export function isRouteHiddenFromChrome(pathname: string): boolean {
  return HIDE_ON.some((re) => re.test(pathname));
}

export type NavItem = {
  href: string;
  labelKey: string;
  defaultLabel: string;
  icon: LucideIcon;
  /** Deals is rendered as the BottomNav center button / SideNav footer CTA. */
  primary?: boolean;
};

/**
 * Primary nav items, sourced once for both BottomNav and SideNav. Labels are
 * content-driven (key + fallback); each surface composes its own render
 * (Deals is the BottomNav center button and the SideNav footer CTA).
 */
export const NAV_ITEMS: readonly NavItem[] = [
  { href: "/feed", labelKey: "nav.home", defaultLabel: "Home", icon: Home },
  { href: "/discover", labelKey: "nav.discover", defaultLabel: "Discover", icon: Search },
  { href: "/deals", labelKey: "nav.deals", defaultLabel: "Deals", icon: Tag, primary: true },
  { href: "/activity", labelKey: "nav.activity", defaultLabel: "Activity", icon: Bell },
  { href: "/profile", labelKey: "nav.profile", defaultLabel: "Profile", icon: User },
];
