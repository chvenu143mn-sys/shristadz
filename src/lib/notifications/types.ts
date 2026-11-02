export type NotificationType = string;

export interface NotificationTypeSpec {
  canonical: string;
  preferenceKey: string | null;
  defaultTtlSeconds: number;
  priority: "normal" | "high";
  pushEligible: boolean;
}

const DAY = 86_400;

const ALIASES: Record<string, string> = {
  BROADCAST: "BROADCAST",
  LEGAL: "POLICY_UPDATE",
};

const SPECS: Record<string, Omit<NotificationTypeSpec, "canonical">> = {
  LIKE: { preferenceKey: "likes", defaultTtlSeconds: DAY, priority: "normal", pushEligible: true },
  COMMENT: { preferenceKey: "comments", defaultTtlSeconds: DAY, priority: "normal", pushEligible: true },
  REPLY: { preferenceKey: "comments", defaultTtlSeconds: DAY, priority: "normal", pushEligible: true },
  MENTION: { preferenceKey: "mentions", defaultTtlSeconds: DAY, priority: "normal", pushEligible: true },
  FOLLOW: { preferenceKey: "followers", defaultTtlSeconds: 2 * DAY, priority: "normal", pushEligible: true },
  CREATOR_UPDATE: { preferenceKey: "creator_updates", defaultTtlSeconds: 3 * DAY, priority: "normal", pushEligible: true },
  PRODUCT_UPDATE: { preferenceKey: "product_updates", defaultTtlSeconds: 3 * DAY, priority: "normal", pushEligible: true },
  PRICE_DROP: { preferenceKey: "price_drops", defaultTtlSeconds: 2 * DAY, priority: "normal", pushEligible: true },
  POLICY_UPDATE: { preferenceKey: "legal_updates_push", defaultTtlSeconds: 30 * DAY, priority: "normal", pushEligible: true },
  SECURITY: { preferenceKey: "security_alerts", defaultTtlSeconds: 30 * DAY, priority: "high", pushEligible: true },
  ACCOUNT_UPDATE: { preferenceKey: "security_alerts", defaultTtlSeconds: 30 * DAY, priority: "high", pushEligible: true },
  SUBSCRIPTION: { preferenceKey: null, defaultTtlSeconds: 7 * DAY, priority: "normal", pushEligible: true },
  MODERATION: { preferenceKey: null, defaultTtlSeconds: 14 * DAY, priority: "normal", pushEligible: true },
  REPORT_UPDATE: { preferenceKey: null, defaultTtlSeconds: 14 * DAY, priority: "normal", pushEligible: true },
  BRAND_OPPORTUNITY: { preferenceKey: "brand_opportunities", defaultTtlSeconds: 7 * DAY, priority: "normal", pushEligible: true },
  BROADCAST: { preferenceKey: "platform_updates", defaultTtlSeconds: 7 * DAY, priority: "normal", pushEligible: true },
  SYSTEM: { preferenceKey: "platform_updates", defaultTtlSeconds: 7 * DAY, priority: "normal", pushEligible: true },
};

// Unknown types stay push-eligible. A new producer must not have its
// notifications silently dropped from push just because the registry lags;
// the preference gate still applies and pushEligible is a coarse kill switch.
const FALLBACK: Omit<NotificationTypeSpec, "canonical"> = {
  preferenceKey: null,
  defaultTtlSeconds: DAY,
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
  return { canonical, ...(SPECS[canonical] ?? FALLBACK) };
}

export const NOTIFICATION_TYPES: readonly NotificationTypeSpec[] = Object.entries(SPECS).map(
  ([canonical, spec]) => ({ canonical, ...spec })
);
