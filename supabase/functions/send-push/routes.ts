/**
 * Deep-link route resolution for the sender.
 *
 * MIRROR of `src/lib/notifications/routes.ts`.
 *
 * Why a mirror rather than an import: `tsconfig.json` excludes
 * `supabase/functions`, and a Deno Edge Function cannot resolve the Next.js
 * `@/` path alias or read outside its own deploy root. The two copies must
 * therefore stay behaviourally identical, and
 * `src/lib/notifications/edge-mirror.test.ts` asserts that by running the
 * same fixture table against both implementations — so drift fails CI rather
 * than silently changing deep-link behaviour between the API and the sender.
 */

import { normalizeRoute } from "./urls.ts";
import { normalizeType } from "./types.ts";

export const NOTIFICATION_FALLBACK_ROUTE = "/activity";

function segment(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const v = value.trim();
  if (!v || v.length > 128) return null;
  if (!/^[A-Za-z0-9._~-]+$/.test(v)) return null;
  if (v === "." || v === "..") return null;
  return v;
}

/**
 * Builds the in-app route for a notification. Returns a same-origin relative
 * path. Unknown types and missing identifiers fall back to the activity feed
 * rather than emitting a broken or unsafe link.
 */
export function buildNotificationRoute(
  type: string | null | undefined,
  data: Record<string, unknown> | null | undefined
): string {
  const canonical = normalizeType(type);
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
      return normalizeRoute(d.destination);

    default:
      return NOTIFICATION_FALLBACK_ROUTE;
  }
}
