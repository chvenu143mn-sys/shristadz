import type { Entitlements, PlanId, PlanStatus } from "@/lib/entitlements";
import type { BillingCycle } from "@/lib/pricing-types";
import { rupees } from "./format";

export { rupees };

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
  GOLD: 79900,
  ELITE: null,
};

/** Standard annual price per plan, in paise. null = no annual option. */
export const STANDARD_ANNUAL_PRICE_PAISE: Record<PlanId, number | null> = {
  FREE: null,
  PRO: 399000,
  GOLD: 799000,
  ELITE: null,
};

/**
 * Silver first-cycle intro price (offer-gated).
 * Lives here (not in `subscriptions.ts`) so client components can import it  - 
 * that module is `server-only`. The payment catalog validates the discounted
 * first charge against it; presentation never displays it as the plan price.
 */
export const LAUNCH_PRICE_PAISE = 9900;

/**
 * Honest intro-offer data: what the FIRST cycle costs and what it renews
 * at. The server only passes a hint down when the matching offer env var
 * is set; the catalog validates charges against the same first amounts.
 */
export const INTRO_OFFERS: Partial<Record<PlanId, { firstPaise: number; thenPaise: number }>> = {
  PRO: { firstPaise: LAUNCH_PRICE_PAISE, thenPaise: STANDARD_PRICE_PAISE.PRO! },
  GOLD: { firstPaise: STANDARD_PRICE_PAISE.PRO!, thenPaise: STANDARD_PRICE_PAISE.GOLD! },
};

export const PLAN_NAMES: Record<PlanId, string> = {
  FREE: "Free",
  PRO: "Creator Silver",
  GOLD: "Creator Gold",
  ELITE: "Elite",
};

export const PLAN_CADENCE: Record<PlanId, string> = {
  FREE: "forever",
  PRO: "per month",
  GOLD: "per month",
  ELITE: "by invitation",
};

/** Subscription state as the customer reads it, not as the enum names it. */
export const STATUS_LABELS: Record<PlanStatus, string> = {
  NONE: "No plan",
  ACTIVE: "Active",
  PAST_DUE: "Payment due",
  CANCELLED: "Cancelled",
  EXPIRED: "Expired",
  REFUNDED: "Refunded",
  CHARGEBACK: "Disputed",
};

/** Identity framing, not feature framing: who you get to be on this tier. */
export const TIER_FOR: Record<PlanId, string> = {
  FREE: "For finding out whether people buy through your videos.",
  PRO: "For creators who publish on a schedule and watch what converts.",
  GOLD: "For creators who publish daily and decide from the numbers.",
  ELITE: "For established creators working directly with brands.",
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
  if (e.analytics) out.push("Full analytics  -  views, watch-through, and clicks");
  if (e.verifiedBadge) out.push("Verified creator badge");
  else out.push("Product tags and store links");
  return out;
}

/** Whole-percent saving of an annual price vs 12 monthly payments. */
export function annualSavingPercent(
  monthlyPaise: number | null,
  annualPaise: number | null
): number | null {
  if (!monthlyPaise || !annualPaise) return null;
  const full = monthlyPaise * 12;
  if (annualPaise >= full) return null;
  return Math.round((1 - annualPaise / full) * 100);
}

/** Equivalent monthly cost of an annual price, so the two cycles compare. */
export function annualPerMonth(annualPaise: number): number {
  return Math.round(annualPaise / 12);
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
  /** Raw paise values so the cycle switcher can re-render without the server. */
  pricePaise: number | null;
  wasPricePaise: number | null;
  annualPricePaise: number | null;
  annualWasPricePaise: number | null;
  /** Percent saved paying yearly, or null when there is no annual option. */
  annualSavePercent: number | null;
  /** Whether this plan can be bought on the annual cycle. */
  hasAnnual: boolean;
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
  /** Annual price in paise, or null when this plan has no annual option. */
  annualPricePaise?: number | null;
  /** Pre-discount annual price in paise, for the anchor. */
  annualWasPricePaise?: number | null;
};

export function toPlanOffer(source: PlanOfferSource): PlanOffer {
  const isInvite = source.id === "ELITE";
  const discount =
    source.wasPricePaise && source.pricePaise && source.wasPricePaise > source.pricePaise
      ? Math.round((1 - source.pricePaise / source.wasPricePaise) * 100)
      : null;
  const annualPricePaise = source.annualPricePaise ?? null;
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
    pricePaise: source.pricePaise,
    wasPricePaise: source.wasPricePaise,
    annualPricePaise,
    annualWasPricePaise: source.annualWasPricePaise ?? null,
    annualSavePercent: annualSavingPercent(source.pricePaise, annualPricePaise),
    hasAnnual: annualPricePaise !== null,
  };
}
