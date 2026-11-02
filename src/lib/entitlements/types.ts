export type PlanId = "FREE" | "PRO" | "GOLD" | "ELITE";

/**
 * The ladder, cheapest first. The runtime mirror of the union above: anything
 * that iterates plans must read this instead of re-typing the list, or a new
 * plan ships in some surfaces and not others.
 */
export const PLAN_ORDER = ["FREE", "PRO", "GOLD", "ELITE"] as const satisfies readonly PlanId[];

export const PLAN_IDS: ReadonlySet<PlanId> = new Set<PlanId>(PLAN_ORDER);

/** Everything above the free tier, in ladder order. */
export const PAID_PLAN_IDS: readonly PlanId[] = PLAN_ORDER.filter((p) => p !== "FREE");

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
  dealLimit: number;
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
    dealLimit: 0,
    analytics: false,
    maxResolution: "720p",
    priorityModeration: false,
    verifiedBadge: false,
  },
  PRO: {
    videoLimit: 20,
    dealLimit: 10,
    analytics: true,
    maxResolution: "1080p",
    priorityModeration: true,
    verifiedBadge: true,
  },
  GOLD: {
    videoLimit: 60,
    dealLimit: 50,
    analytics: true,
    maxResolution: "1080p",
    priorityModeration: true,
    verifiedBadge: true,
  },
  ELITE: {
    videoLimit: 100,
    dealLimit: 200,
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
  return typeof value === "string" && PLAN_IDS.has(value as PlanId);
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