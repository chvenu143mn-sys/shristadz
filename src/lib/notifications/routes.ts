import { normalizeNotificationType } from "./types";

/**
 * Deep-link route registry — the single source of truth for where an
 * in-app notification sends the user.
 *
 * Every prefix below ends in "/" on purpose: that makes "/video/" a boundary
 * match, so "/video/abc" is allowed while a lookalike like "/video-evil"
 * is not. Prefixes without a trailing slash ("/feed", "/activity") are
 * exact-or-slash matches only.
 */
export const ALLOWED_ROUTE_PREFIXES: readonly string[] = [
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
];

export const NOTIFICATION_FALLBACK_ROUTE = "/activity";

function isBoundaryMatch(pathname: string, prefix: string): boolean {
  if (prefix.endsWith("/")) return pathname.startsWith(prefix);
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

/**
 * True only for a same-site absolute path that matches a known prefix at a
 * segment boundary. Rejects absolute URLs, protocol-relative "//evil.com",
 * backslash tricks, scheme smuggling and path traversal.
 */
export function isSafeInternalRoute(route: unknown): route is string {
  if (typeof route !== "string") return false;
  if (route.length === 0 || route.length > 512) return false;
  if (!route.startsWith("/")) return false;
  // "//evil.com" is protocol-relative and would leave the origin.
  if (route.startsWith("//")) return false;
  // Backslashes are normalised to slashes by some URL parsers.
  if (route.includes("\\")) return false;
  if (route.includes("\n") || route.includes("\r")) return false;
  // Control characters.
  if (/[\u0000-\u001f\u007f]/.test(route)) return false;

  let pathname: string;
  try {
    // Base is a fixed same-origin placeholder; only the path is inspected.
    const parsed = new URL(route, "https://internal.invalid");
    if (parsed.origin !== "https://internal.invalid") return false;
    pathname = parsed.pathname;
  } catch {
    return false;
  }

  if (pathname.includes("..")) return false;

  return ALLOWED_ROUTE_PREFIXES.some((p) => isBoundaryMatch(pathname, p));
}

function segment(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const v = value.trim();
  if (!v || v.length > 128) return null;
  // A single path segment: no slashes, no traversal, no scheme.
  if (!/^[A-Za-z0-9._~-]+$/.test(v)) return null;
  if (v === "." || v === "..") return null;
  return v;
}

/**
 * Builds the in-app route for a notification. Unknown types and missing
 * identifiers fall back to the activity feed rather than emitting a broken
 * or unsafe link.
 */
export function buildNotificationRoute(
  type: string | null | undefined,
  data: Record<string, unknown> | null | undefined
): string {
  const canonical = normalizeNotificationType(type);
  const d = data ?? {};

  const videoId = segment(d.videoId);
  const productId = segment(d.productId);
  const username = segment(d.actorUsername);
  const slug = segment(d.slug);

  switch (canonical) {
    case "LIKE":
    case "COMMENT":
    case "REPLY":
    case "MENTION":
    case "MODERATION":
    case "REPORT_UPDATE":
      return videoId ? `/video/${videoId}` : NOTIFICATION_FALLBACK_ROUTE;

    case "FOLLOW":
      return username ? `/u/${username}` : NOTIFICATION_FALLBACK_ROUTE;

    case "PRODUCT_UPDATE":
    case "PRICE_DROP":
      return productId ? `/product/${productId}` : NOTIFICATION_FALLBACK_ROUTE;

    case "POLICY_UPDATE":
      return slug ? `/legal/${slug}` : "/legal/privacy";

    case "BRAND_OPPORTUNITY":
    case "CREATOR_UPDATE":
      return "/settings";

    case "SUBSCRIPTION":
      return "/settings/billing";

    case "SECURITY":
    case "ACCOUNT_UPDATE":
      return "/settings/security";

    case "BROADCAST":
      // Broadcasts may carry an explicit destination, but only an allowlisted one.
      if (isSafeInternalRoute(d.destination)) return d.destination;
      return NOTIFICATION_FALLBACK_ROUTE;

    default:
      return NOTIFICATION_FALLBACK_ROUTE;
  }
}
