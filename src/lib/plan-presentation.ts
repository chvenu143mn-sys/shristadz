import type { Entitlements, PlanId } from "@/lib/entitlements";

/**
 * Presentation helpers for the pricing surface.
 *
 * Pure and dependency-free on purpose: the client component imports the
 * `PlanOffer` type from here, so this module must never pull in a server-only
 * module (no DB client, no env secrets).
 *
 * Marketing copy is DERIVED from PLAN_ENTITLEMENTS rather than written by
 * hand. A hand-written limit is how a pricing page ends up advertising a quota
 * the upload gate does not enforce.
 */

/** Standard monthly price per plan, in paise. Display only, never authoritative. */
export const STANDARD_PRICE_PAISE: Record<PlanId, number | null> = {
  FREE: 0,
  PRO: 39900,
  ELITE: null,
};

export function rupees(paise: number): string {
  return `₹${Math.round(paise / 100).toLocaleString("en-IN")}`;
}

const PLAN_NAMES: Record<PlanId, string> = {
  FREE: "Free",
  PRO: "Creator Pro",
  ELITE: "Elite",
};

const PLAN_CADENCE: Record<PlanId, string> = {
  FREE: "forever",
  PRO: "per month",
  ELITE: "by invitation",
};

export function planDisplayName(plan: PlanId): string {
  return PLAN_NAMES[plan];
}

/** Feature bullets for a plan, derived from its entitlements. */
export function featuresFor(e: Entitlements): string[] {
  const out = [
    `${e.videoLimit.toLocaleString("en-IN")} videos per month`,
    `${e.maxResolution} uploads`,
    e.priorityModeration ? "Priority review queue" : "Standard review queue",
  ];
  if (e.analytics) out.push("Full analytics — views, watch-through, and clicks");
  if (e.verifiedBadge) out.push("Verified creator badge");
  else out.push("Product tags and store links");
  return out;
}

export type PlanOffer = {
  id: PlanId;
  name: string;
  price: string;
  wasPrice: string | null;
  cadence: string;
  features: string[];
  videoLimit: number;
  analytics: boolean;
  maxResolution: string;
  priorityModeration: boolean;
  verifiedBadge: boolean;
  /** Whole-percent saving vs the standard price, or null when not discounted. */
  savePercent: number | null;
  /** Admin-authored one-liner describing who the plan is for. */
  summary?: string;
  /** Admin-authored badge, e.g. "Most popular". */
  badge?: string | null;
  /** Admin-authored bullets appended after the derived ones. */
  extraFeatures?: string[];
  /** Display name override from config; falls back to the canonical name. */
  nameOverride?: string;
  /** Whether the plan is shown on the surface at all. */
  visible?: boolean;
};

export type PlanOfferSource = {
  id: PlanId;
  entitlements: Entitlements;
  /** Actual current price in paise, or null for invite-only. */
  pricePaise: number | null;
  /** Pre-discount price in paise, when a launch price is active. */
  wasPricePaise: number | null;
};

export function toPlanOffer(source: PlanOfferSource): PlanOffer {
  const isInvite = source.id === "ELITE";
  const discount =
    source.wasPricePaise && source.pricePaise && source.wasPricePaise > source.pricePaise
      ? Math.round((1 - source.pricePaise / source.wasPricePaise) * 100)
      : null;
  return {
    id: source.id,
    name: PLAN_NAMES[source.id],
    price: isInvite ? "Invite" : rupees(source.pricePaise ?? 0),
    wasPrice: source.wasPricePaise ? rupees(source.wasPricePaise) : null,
    cadence: PLAN_CADENCE[source.id],
    features: featuresFor(source.entitlements),
    videoLimit: source.entitlements.videoLimit,
    analytics: source.entitlements.analytics,
    maxResolution: source.entitlements.maxResolution,
    priorityModeration: source.entitlements.priorityModeration,
    verifiedBadge: source.entitlements.verifiedBadge,
    savePercent: discount,
  };
}
