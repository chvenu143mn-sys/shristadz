/**
 * Mobile mirror of the backend notification contract.
 *
 * Source of truth lives server-side:
 * - `src/lib/notifications/types.ts` (type registry, priorities, TTL)
 * - `supabase/functions/send-push/providers/fcm.ts` (payload shape)
 * - `supabase/migrations/202610310002_device_registrations.sql` (device RPCs)
 *
 * Keep these types in sync with the backend. They are duplicated here because
 * the mobile app is a separate build root (like `apps/admin`) and cannot
 * import across the repo root.
 */

/** Mirror of the server's canonical notification types (types.ts SPECS). */
export const NOTIFICATION_TYPES = [
  "LIKE",
  "COMMENT",
  "REPLY",
  "MENTION",
  "FOLLOW",
  "CREATOR_UPDATE",
  "PRODUCT_UPDATE",
  "PRICE_DROP",
  "POLICY_UPDATE",
  "SECURITY",
  "ACCOUNT_UPDATE",
  "SUBSCRIPTION",
  "MODERATION",
  "REPORT_UPDATE",
  "BRAND_OPPORTUNITY",
  "BROADCAST",
  "SYSTEM",
] as const;

export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export interface NotificationTypeSpec {
  canonical: string;
  preferenceKey: string | null;
  defaultTtlSeconds: number;
  priority: "normal" | "high";
  pushEligible: boolean;
}

export const NOTIFICATION_TYPE_SPECS: Record<string, NotificationTypeSpec> = {
  LIKE: { canonical: "LIKE", preferenceKey: "likes", defaultTtlSeconds: 86400, priority: "normal", pushEligible: true },
  COMMENT: { canonical: "COMMENT", preferenceKey: "comments", defaultTtlSeconds: 86400, priority: "normal", pushEligible: true },
  REPLY: { canonical: "REPLY", preferenceKey: "comments", defaultTtlSeconds: 86400, priority: "normal", pushEligible: true },
  MENTION: { canonical: "MENTION", preferenceKey: "mentions", defaultTtlSeconds: 86400, priority: "normal", pushEligible: true },
  FOLLOW: { canonical: "FOLLOW", preferenceKey: "followers", defaultTtlSeconds: 172800, priority: "normal", pushEligible: true },
  CREATOR_UPDATE: { canonical: "CREATOR_UPDATE", preferenceKey: "creator_updates", defaultTtlSeconds: 259200, priority: "normal", pushEligible: true },
  PRODUCT_UPDATE: { canonical: "PRODUCT_UPDATE", preferenceKey: "product_updates", defaultTtlSeconds: 259200, priority: "normal", pushEligible: true },
  PRICE_DROP: { canonical: "PRICE_DROP", preferenceKey: "price_drops", defaultTtlSeconds: 172800, priority: "normal", pushEligible: true },
  POLICY_UPDATE: { canonical: "POLICY_UPDATE", preferenceKey: "legal_updates_push", defaultTtlSeconds: 2592000, priority: "normal", pushEligible: true },
  SECURITY: { canonical: "SECURITY", preferenceKey: "security_alerts", defaultTtlSeconds: 2592000, priority: "high", pushEligible: true },
  ACCOUNT_UPDATE: { canonical: "ACCOUNT_UPDATE", preferenceKey: "security_alerts", defaultTtlSeconds: 2592000, priority: "high", pushEligible: true },
  SUBSCRIPTION: { canonical: "SUBSCRIPTION", preferenceKey: null, defaultTtlSeconds: 604800, priority: "normal", pushEligible: true },
  MODERATION: { canonical: "MODERATION", preferenceKey: null, defaultTtlSeconds: 1209600, priority: "normal", pushEligible: true },
  REPORT_UPDATE: { canonical: "REPORT_UPDATE", preferenceKey: null, defaultTtlSeconds: 1209600, priority: "normal", pushEligible: true },
  BRAND_OPPORTUNITY: { canonical: "BRAND_OPPORTUNITY", preferenceKey: "brand_opportunities", defaultTtlSeconds: 604800, priority: "normal", pushEligible: true },
  BROADCAST: { canonical: "BROADCAST", preferenceKey: "platform_updates", defaultTtlSeconds: 604800, priority: "normal", pushEligible: true },
  SYSTEM: { canonical: "SYSTEM", preferenceKey: "platform_updates", defaultTtlSeconds: 604800, priority: "normal", pushEligible: true },
};

// Alias map mirroring the server registry: BROADCAST resolves to itself,
// LEGAL (legacy rows) resolves to POLICY_UPDATE.
const ALIASES: Record<string, string> = {
  BROADCAST: "BROADCAST",
  LEGAL: "POLICY_UPDATE",
};

// Unknown types stay push-eligible (mirrors the server FALLBACK). A new
// producer must not have its notifications silently dropped from push just
// because the registry lags; the preference gate still applies and
// pushEligible is a coarse kill switch.
const FALLBACK: Omit<NotificationTypeSpec, "canonical"> = {
  preferenceKey: null,
  defaultTtlSeconds: 86400,
  priority: "normal",
  pushEligible: true,
};

export function normalizeNotificationType(raw: string | null | undefined): string {
  const key = (raw ?? "").trim().toUpperCase();
  if (!key) return "SYSTEM";
  return ALIASES[key] ?? key;
}

export function getNotificationTypeSpec(raw: string | null | undefined): NotificationTypeSpec {
  const canonical = normalizeNotificationType(raw);
  return { canonical, ...(NOTIFICATION_TYPE_SPECS[canonical] ?? FALLBACK) };
}

/**
 * FCM data payload as sent by `send-push` (fcm.ts buildFcmPayload).
 * The server deliberately OMITS the `notification` block: the client renders
 * the local notification itself from `data`, so the OS and app never both
 * display it. schemaVersion "1" is the current shape.
 */
export interface FcmDataPayload {
  notificationId: string;
  type: string;
  route: string;
  title: string;
  body: string;
  schemaVersion: string;
}

export function isFcmDataPayload(value: unknown): value is FcmDataPayload {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.notificationId === "string" &&
    typeof v.type === "string" &&
    typeof v.route === "string" &&
    typeof v.title === "string" &&
    typeof v.body === "string" &&
    v.schemaVersion === "1"
  );
}

/** Permission states matching `device_registrations.permission_state`. */
export type DevicePermissionState = "unknown" | "granted" | "denied" | "provisional" | "not_determined";

export interface DeviceRegistrationInput {
  platform: "ANDROID" | "IOS";
  token: string;
  installationId?: string;
  appVersion?: string;
  osVersion?: string;
  deviceName?: string;
  locale?: string;
  timeZone?: string;
  permissionState: DevicePermissionState;
}

export interface NotificationPreferences {
  [key: string]: boolean;
}
