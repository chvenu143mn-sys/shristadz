import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { PricingConfig, Testimonial, PricingPlanOverride } from "@/lib/pricing-types";

/**
 * Pricing-surface configuration, editable from the admin panel without a deploy.
 *
 * Stored as JSON in AppSetting under `pricing_config`, the same config mechanism
 * already used for `maintenance_mode` and `creator_approval_required`. An
 * absent row means the defaults below apply, so the page never breaks.
 *
 * IMPORTANT — sample data: the default testimonials and ROI figures carry
 * `isSample: true`. The UI labels every sample entry as "Sample" so invented
 * quotes can never be presented as real endorsements. Replace them with real
 * creator quotes in the admin panel; the labels disappear automatically.
 */

const SAMPLE_TESTIMONIALS: Testimonial[] = [
  {
    id: "sample-1",
    name: "Ananya Rao",
    handle: "@ananya.reviews",
    avatarUrl: "",
    quote:
      "I was rationing uploads and still not posting enough to be taken seriously. Twenty a month changed that — I post daily now and the analytics finally tell me which format is worth repeating.",
    result: "Went from 4 to 20 uploads a month",
    plan: "PRO",
    isSample: true,
  },
  {
    id: "sample-2",
    name: "Karthik Menon",
    handle: "@karthik.tech",
    avatarUrl: "",
    quote:
      "The click numbers are the whole thing. I used to guess which product to feature. Now I can see one format gets three times the store clicks, so I stopped making the other one.",
    result: "Doubled product-link clicks in a month",
    plan: "PRO",
    isSample: true,
  },
  {
    id: "sample-3",
    name: "Priya Nair",
    handle: "@priya.home",
    avatarUrl: "",
    quote:
      "Priority review means my videos go live the same day a trend shows up, not two days later. That timing is the difference between a video doing well and doing nothing.",
    result: "Same-day publishing on trends",
    plan: "PRO",
    isSample: true,
  },
];

const DEFAULT_PRICING_CONFIG: PricingConfig = {
  eyebrow: "Launch price · limited period",
  headline: "Publish every day. Not four times a month.",
  subhead:
    "Creator Silver gives you 20 uploads a month, the analytics that show which videos actually drive store clicks, and priority review — at the launch price.",
  ctaLabel: "Start Creator Silver",
  targetPlan: "PRO",
  ctaReassurance: "Cancel anytime · UPI AutoPay",
  defaultCycle: "monthly",
  annualNote: "Two months free when you pay for a year.",
  plans: [
    {
      id: "FREE",
      name: "Free",
      pricePaise: 0,
      wasPricePaise: null,
      cadence: "forever",
      summary: "For finding out whether people buy through your videos.",
      badge: null,
      visible: true,
    },
    {
      id: "PRO",
      name: "Creator Silver",
      pricePaise: 39900,
      wasPricePaise: null,
      annualPricePaise: 399000,
      annualWasPricePaise: 478800,
      cadence: "per month",
      summary: "For creators who publish on a schedule and watch what converts.",
      badge: "Recommended",
      visible: true,
    },
    {
      id: "GOLD",
      name: "Creator Gold",
      pricePaise: 79900,
      wasPricePaise: null,
      annualPricePaise: 799000,
      annualWasPricePaise: 958800,
      cadence: "per month",
      summary: "For creators who publish daily and decide from the numbers.",
      badge: null,
      visible: true,
    },
    {
      id: "ELITE",
      name: "Elite",
      pricePaise: null,
      wasPricePaise: null,
      cadence: "by invitation",
      summary: "For established creators working directly with brands.",
      badge: null,
      visible: true,
    },
  ],
  testimonials: SAMPLE_TESTIMONIALS,
  proofStats: [],
};

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/**
 * Merge stored config over the defaults.
 *
 * Deliberately shallow and defensive: an admin editing one field must not wipe
 * the others, and a malformed row must fall back rather than throw and take the
 * billing page down.
 */
function mergeConfig(stored: unknown): PricingConfig {
  if (!isRecord(stored)) return DEFAULT_PRICING_CONFIG;

  const base = DEFAULT_PRICING_CONFIG;
  const plans = Array.isArray(stored.plans)
    ? (stored.plans.filter(isRecord) as unknown as PricingPlanOverride[])
    : base.plans;

  const testimonials = Array.isArray(stored.testimonials)
    ? (stored.testimonials.filter(isRecord) as unknown as Testimonial[]).map((t) => ({
        ...t,
        isSample: t.isSample !== false,
      }))
    : base.testimonials;

  const proofStats = Array.isArray(stored.proofStats)
    ? (stored.proofStats.filter(isRecord) as unknown as PricingConfig["proofStats"])
    : base.proofStats;

  return {
    eyebrow: typeof stored.eyebrow === "string" ? stored.eyebrow : base.eyebrow,
    headline: typeof stored.headline === "string" ? stored.headline : base.headline,
    subhead: typeof stored.subhead === "string" ? stored.subhead : base.subhead,
    ctaLabel: typeof stored.ctaLabel === "string" ? stored.ctaLabel : base.ctaLabel,
    targetPlan: (stored.targetPlan as PricingConfig["targetPlan"]) ?? base.targetPlan,
    ctaReassurance:
      typeof stored.ctaReassurance === "string" ? stored.ctaReassurance : base.ctaReassurance,
    defaultCycle:
      stored.defaultCycle === "annual" || stored.defaultCycle === "monthly"
        ? stored.defaultCycle
        : base.defaultCycle,
    annualNote: typeof stored.annualNote === "string" ? stored.annualNote : base.annualNote,
    plans,
    testimonials,
    proofStats,
  };
}

export async function getPricingConfig(): Promise<PricingConfig> {
  try {
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("AppSetting")
      .select("value")
      .eq("key", "pricing_config")
      .maybeSingle();

    // A config-store failure must not take the billing page down: fall back to
    // defaults, which are valid.
    if (error || !data?.value) return DEFAULT_PRICING_CONFIG;

    // AppSetting.value is `text`, so the config is stored as a JSON string.
    if (typeof data.value === "string") {
      try {
        return mergeConfig(JSON.parse(data.value));
      } catch {
        // Malformed JSON must not break the page.
        return DEFAULT_PRICING_CONFIG;
      }
    }

    return mergeConfig(data.value);
  } catch {
    return DEFAULT_PRICING_CONFIG;
  }
}

export { DEFAULT_PRICING_CONFIG, SAMPLE_TESTIMONIALS };