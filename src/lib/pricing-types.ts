import type { PlanId } from "@/lib/entitlements";

/**
 * Pricing-surface configuration types.
 *
 * Client-safe by design: no server-only imports, no env access. The server
 * reads the stored config (pricing-config.ts) and passes it down as props, so
 * the client never decides price, quota, or what counts as proof.
 */

export type Testimonial = {
  /** Stable id so the admin panel can reorder without collisions. */
  id: string;
  name: string;
  /** e.g. "@maya.builds"  -  shown under the name. */
  handle: string;
  /** Avatar image URL. Empty renders initials instead. */
  avatarUrl: string;
  /** The quote itself. Keep it specific and short. */
  quote: string;
  /** The concrete outcome, e.g. "12k views on one reel". */
  result: string;
  /** Which plan this creator is on. */
  plan: PlanId;
  /**
   * True while this is placeholder copy. The UI marks sample entries so
   * invented quotes can never pass as real endorsements.
   */
  isSample: boolean;
};

export type ProofStat = {
  id: string;
  label: string;
  value: string;
  isSample: boolean;
};

export type PlanFeatureFlag =
  | "videoLimit"
  | "maxResolution"
  | "priorityModeration"
  | "analytics"
  | "verifiedBadge";

export type BillingCycle = "monthly" | "annual";

export type PricingPlanOverride = {
  id: PlanId;
  /** Display name, e.g. "Creator Silver". */
  name?: string;
  /** Price in paise. null = invite-only / not purchasable. */
  pricePaise?: number | null;
  /** Pre-discount price in paise, for the anchor. */
  wasPricePaise?: number | null;
  /**
   * Annual price in paise. Undefined/null means this plan has NO annual option,
   * and the cycle switcher hides itself when no visible plan offers one.
   */
  annualPricePaise?: number | null;
  /** Pre-discount annual price in paise, for the anchor. */
  annualWasPricePaise?: number | null;
  /** Short line under the price, e.g. "per month". */
  cadence?: string;
  /** Extra marketing bullets appended to the derived entitlement list. */
  extraFeatures?: string[];
  /** Manual badge, e.g. "Most popular". */
  badge?: string | null;
  /** Whether this plan is shown at all. */
  visible?: boolean;
  /** One-line summary of who it is for. */
  summary?: string;
};

export type PricingConfig = {
  /** Small label above the headline. */
  eyebrow: string;
  /** Headline of the single offer. */
  headline: string;
  /** Supporting line under the headline. */
  subhead: string;
  /** Label on the primary CTA. */
  ctaLabel: string;
  /** The plan the page is selling. */
  targetPlan: PlanId;
  /** Reassurance under the CTA, e.g. "Cancel anytime · UPI AutoPay". */
  ctaReassurance: string;
  /** Which cycle is preselected when both are offered. */
  defaultCycle: BillingCycle;
  /** Note under the cycle switch, e.g. "Two months free paying yearly". */
  annualNote: string;
  plans: PricingPlanOverride[];
  testimonials: Testimonial[];
  proofStats: ProofStat[];
};