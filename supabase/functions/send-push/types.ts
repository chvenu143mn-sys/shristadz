/**
 * Notification type policy for the sender.
 *
 * MIRROR of the preference/priority halves of `src/lib/notifications/types.ts`.
 *
 * Why a mirror rather than an import: `tsconfig.json` excludes
 * `supabase/functions`, and a Deno Edge Function deploys only its own
 * directory, so it cannot resolve the Next.js `@/` alias or read outside its
 * deploy root. `src/lib/notifications/edge-mirror.test.ts` runs the registry
 * against these tables and fails on any disagreement.
 *
 * This file exists because the policy previously lived inline in `index.ts`,
 * where it could not be imported and therefore could not be drift-tested. It
 * had drifted: `platform_updates` was exposed as a live toggle in
 * Settings -> Notifications ("Platform updates") while no type mapped to it
 * here, so flipping the toggle changed nothing. `broadcast` is the
 * highest-volume notification type in production, so the toggle was wrong for
 * the majority of real sends.
 */

/** Canonical type -> preference column on user_notification_preferences. */
export const PREFERENCE_KEYS: Record<string, string> = {
  LIKE: "likes",
  COMMENT: "comments",
  REPLY: "comments",
  MENTION: "mentions",
  FOLLOW: "followers",
  CREATOR_UPDATE: "creator_updates",
  PRODUCT_UPDATE: "product_updates",
  PRICE_DROP: "price_drops",
  POLICY_UPDATE: "legal_updates_push",
  SECURITY: "security_alerts",
  ACCOUNT_UPDATE: "security_alerts",
  BRAND_OPPORTUNITY: "brand_opportunities",
  BROADCAST: "platform_updates",
  SYSTEM: "platform_updates",
};

/**
 * Which types may use high-priority delivery. High priority can wake a device
 * from Doze, so it is reserved for time-sensitive notifications. Everything
 * social stays "normal".
 */
export const TYPE_PRIORITY: Record<string, "normal" | "high"> = {
  SECURITY: "high",
  ACCOUNT_UPDATE: "high",
};

/**
 * Canonicalises a raw `Notification.type`. Mirrors normalizeNotificationType()
 * in src/lib/notifications/types.ts, including the lowercase live aliases.
 */
export function normalizeType(raw: string | null | undefined): string {
  const key = (raw ?? "").trim().toUpperCase();
  if (!key) return "SYSTEM";
  return key === "LEGAL" ? "POLICY_UPDATE" : key;
}
