/**
 * Origin-agnostic URL building + deep-link allowlisting for the sender.
 *
 * WHY THIS EXISTS (real bug):
 * This function used to hardcode `BASE_URL = "https://www.getnayi.com"`.
 * Both `getnayi.com` and `www.getnayi.com` serve the app (verified: both
 * return 200 with no redirect), but `public/sw.js` validates the deep link
 * against `self.location.origin`. An apex-registered service worker therefore
 * rejected every www-prefixed URL, silently discarding the target route and
 * opening `/activity` instead of the video or profile the user tapped.
 *
 * The fix: never emit a cross-host absolute URL. Deep links are emitted as
 * SAME-ORIGIN RELATIVE paths, which the service worker resolves against
 * whatever origin the app is actually installed on.
 */

/**
 * Allowlisted route prefixes. Every entry ends in "/" or is an exact route;
 * matching is boundary-aware so "/video-evil" is not accepted by "/video/".
 */
export const ALLOWED_ROUTE_PREFIXES = [
  "/feed",
  "/discover",
  "/activity",
  "/alerts",
  "/profile",
  "/settings",
  "/security",
  "/saved",
  "/trending",
  "/search",
  "/hashtags",
  "/deals",
  "/pricing",
  "/legal/",
  "/u/",
  "/video/",
  "/product/",
  "/brand/",
  "/creator/",
  "/category/",
  "/h/",
] as const;

export const NOTIFICATION_FALLBACK_ROUTE = "/activity";

function isBoundaryMatch(pathname: string, prefix: string): boolean {
  if (prefix.endsWith("/")) return pathname.startsWith(prefix);
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

/**
 * True only for a same-site absolute path matching a known prefix at a
 * segment boundary. Absolute URLs are rejected outright — the caller must
 * pass an internal path, never a full origin.
 */
export function isAllowedRoute(route: unknown): route is string {
  if (typeof route !== "string") return false;
  if (route.length === 0 || route.length > 512) return false;
  if (!route.startsWith("/")) return false;
  if (route.startsWith("//")) return false;
  if (route.includes("\\")) return false;
  if (/[\u0000-\u001f\u007f]/.test(route)) return false;

  let pathname: string;
  try {
    const parsed = new URL(route, "https://internal.invalid");
    if (parsed.origin !== "https://internal.invalid") return false;
    pathname = parsed.pathname;
  } catch {
    return false;
  }

  if (pathname.includes("..")) return false;
  return ALLOWED_ROUTE_PREFIXES.some((p) => isBoundaryMatch(pathname, p));
}

/** Lowest precedence: a same-origin relative path, or nothing at all. */
export function normalizeRoute(route: unknown): string {
  return isAllowedRoute(route) ? route : NOTIFICATION_FALLBACK_ROUTE;
}
