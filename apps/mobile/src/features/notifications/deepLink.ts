/**
 * Deep-link routing contract for notifications.
 *
 * The server sends a `route` field (a same-origin relative path like
 * `/video/abc`) inside the FCM data payload, built by the authoritative
 * `buildNotificationRoute` / `isSafeInternalRoute` in
 * `src/lib/notifications/routes.ts`. This module mirrors that registry for
 * the native app. No external URL from a payload is ever trusted.
 */

export interface NotificationRouteTarget {
  route: string;
  screen: string;
  params?: Record<string, string>;
}

/**
 * Mirror of the server's ALLOWED_ROUTE_PREFIXES (routes.ts). Prefixes with a
 * trailing slash are boundary matches (`/video/abc` allowed, `/video-evil`
 * not); the rest are exact-or-slash matches.
 */
export const NOTIFICATION_ROUTE_MAP: NotificationRouteTarget[] = [
  { route: "/feed", screen: "Feed" },
  { route: "/discover", screen: "Discover" },
  { route: "/activity", screen: "Activity" },
  { route: "/alerts", screen: "Alerts" },
  { route: "/profile", screen: "Profile" },
  { route: "/settings", screen: "Settings" },
  { route: "/security", screen: "Security" },
  { route: "/saved", screen: "Saved" },
  { route: "/trending", screen: "Trending" },
  { route: "/search", screen: "Search" },
  { route: "/hashtags", screen: "Hashtags" },
  { route: "/deals", screen: "Deals" },
  { route: "/pricing", screen: "Pricing" },
  { route: "/legal/", screen: "Legal", params: { slug: "path" } },
  { route: "/u/", screen: "Profile", params: { username: "path" } },
  { route: "/video/", screen: "Video", params: { id: "path" } },
  { route: "/product/", screen: "Product", params: { id: "path" } },
  { route: "/brand/", screen: "Brand", params: { id: "path" } },
  { route: "/creator/", screen: "Creator", params: { id: "path" } },
  { route: "/category/", screen: "Category", params: { id: "path" } },
  { route: "/h/", screen: "Hashtag", params: { id: "path" } },
];

export const NOTIFICATION_FALLBACK = { route: "/activity", screen: "Activity" } as const;

function isBoundaryMatch(pathname: string, prefix: string): boolean {
  if (prefix.endsWith("/")) return pathname.startsWith(prefix);
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

/**
 * Resolve a server-provided route into a target for app navigation.
 *
 * - Only relative paths that match a known prefix at a segment boundary are
 *   accepted; absolute URLs, protocol-relative `//evil.com`, backslashes and
 *   traversal are rejected.
 * - Everything else falls back to the Activity screen.
 */
export function resolveNotificationRoute(route: string): NotificationRouteTarget {
  if (typeof route !== "string" || route.length === 0 || route.length > 512) {
    return { ...NOTIFICATION_FALLBACK };
  }
  if (!route.startsWith("/") || route.startsWith("//")) {
    return { ...NOTIFICATION_FALLBACK };
  }
  if (route.includes("\\") || route.includes("\n") || route.includes("\r")) {
    return { ...NOTIFICATION_FALLBACK };
  }
  if (/[\u0000-\u001f\u007f]/.test(route) || route.includes("..")) {
    return { ...NOTIFICATION_FALLBACK };
  }

  for (const entry of NOTIFICATION_ROUTE_MAP) {
    if (isBoundaryMatch(route, entry.route)) {
      if (entry.route.endsWith("/")) {
        const rest = route.slice(entry.route.length);
        const id = rest.split("/")[0] ?? "";
        if (!id) return { ...NOTIFICATION_FALLBACK };
        const key = Object.keys(entry.params ?? {})[0] ?? "id";
        return { route: entry.route, screen: entry.screen, params: { [key]: id } };
      }
      return { route: entry.route, screen: entry.screen };
    }
  }

  return { ...NOTIFICATION_FALLBACK };
}
