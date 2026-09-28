export type PlanId = "FREE" | "PRO" | "GOLD" | "ELITE";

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
  GOLD: {
    videoLimit: 60,
    analytics: true,
    maxResolution: "1080p",
    priorityModeration: true,
    verifiedBadge: true,
  },
  ELITE: {
    videoLimit: 100,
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
  return value === "FREE" || value === "PRO" || value === "GOLD" || value === "ELITE";
}

/** Ordering of the ladder: a checkout may only move upward while ACTIVE. */
export const PlanRank: Record<PlanId, number> = {
  FREE: 0,
  PRO: 1,
  GOLD: 2,
  ELITE: 3,
};

export function planRank(plan: string): number {
  return isPlanId(plan) ? PlanRank[plan] : -1;
}