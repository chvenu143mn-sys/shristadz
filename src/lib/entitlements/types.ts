export type PlanId = "FREE" | "PRO" | "ELITE";

export type PlanStatus =
  | "NONE"
  | "ACTIVE"
  | "PAST_DUE"
  | "CANCELLED"
  | "EXPIRED"
  | "REFUNDED"
  | "CHARGEBACK";

export type Entitlements = {
  videoLimit: number;
  analytics: boolean;
  maxResolution: "720p" | "1080p";
  priorityModeration: boolean;
  verifiedBadge: boolean;
};

export type Subscription = {
  plan: PlanId;
  status: PlanStatus;
  startedAt: string | null;
  renewsAt: string | null;
  providerRef: string | null;
};

export const PlanEntitlements: Record<PlanId, Entitlements> = {
  FREE: {
    videoLimit: 4,
    analytics: false,
    maxResolution: "720p",
    priorityModeration: false,
    verifiedBadge: false,
  },
  PRO: {
    videoLimit: 20,
    analytics: true,
    maxResolution: "1080p",
    priorityModeration: true,
    verifiedBadge: true,
  },
  ELITE: {
    videoLimit: 1000,
    analytics: true,
    maxResolution: "1080p",
    priorityModeration: true,
    verifiedBadge: true,
  },
};

export function planEntitlements(plan: PlanId): Entitlements {
  return PlanEntitlements[plan] ?? PlanEntitlements.FREE;
}

export function isPlanId(value: unknown): value is PlanId {
  return value === "FREE" || value === "PRO" || value === "ELITE";
}