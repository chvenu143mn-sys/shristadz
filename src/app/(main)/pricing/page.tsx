import { type Metadata } from "next";
import Link from "next/link";
import { ShoppingCart, Check, Star } from "lucide-react";
import { resolveRazorpayPlan } from "@/lib/razorpay";
import { getPricingConfig, DEFAULT_PRICING_CONFIG } from "@/lib/pricing-config";
import { PLAN_ORDER, planEntitlements } from "@/lib/entitlements";
import type { PlanId } from "@/lib/entitlements/types";
import { STANDARD_PRICE_PAISE } from "@/lib/plan-presentation";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Pricing",
  description: "Choose your creator plan. Creator Silver or Gold for upload limits and analytics. No hidden fees.",
};

/**
 * Calculate the discount percentage between original and discounted price.
 */
function discountPercent(original: number, discounted: number): number | null {
  if (original <= discounted) return null;
  return Math.round((1 - discounted / original) * 100);
}

export default async function PricingPage() {
  // Public pricing needs no auth  -  anyone browsing can decide.
  // What is actually purchasable comes from the Razorpay plan catalog.
  const config = await getPricingConfig();

  // Build offers from catalog + config overrides.
  const plans = PLAN_ORDER.map((id) => {
    const cfg = config.plans.find((p) => p.id === id);
    const standard = STANDARD_PRICE_PAISE[id];

    const pricePaise = cfg?.pricePaise ?? (id === "FREE" ? 0 : standard);
    const wasPricePaise = cfg?.wasPricePaise ?? null;
    const annualPaise = cfg?.annualPricePaise ?? null;
    const annualWasPaise = cfg?.annualWasPricePaise ?? null;

    const isFree = id === "FREE";
    const isElite = id === "ELITE";

    const priceDisplay = isFree
      ? "Free"
      : isElite
        ? "Invite-only"
        : `₹${(pricePaise! / 100).toLocaleString("en-IN")}`;

    const wasPriceDisplay = wasPricePaise
      ? `₹${(wasPricePaise! / 100).toLocaleString("en-IN")}`
      : null;

    const savePercent =
      wasPricePaise && pricePaise
        ? discountPercent(wasPricePaise, pricePaise)
        : null;

    // Annual savings
    const annualSavePercent =
      annualPaise && annualWasPaise
        ? discountPercent(annualWasPaise, annualPaise)
        : null;

    const ents = planEntitlements(id);
    const features = [
      `${ents.videoLimit.toLocaleString("en-IN")} videos per month`,
      ents.maxResolution === "1080p" ? "1080p uploads" : "720p uploads",
      ents.priorityModeration ? "Priority review queue" : "Standard review queue",
    ];
    if (ents.analytics) features.push("Full analytics dashboard");
    if (ents.verifiedBadge) features.push("Verified creator badge");

    const canBuyMonthly = id === "FREE" ? false : resolveRazorpayPlan(id, "monthly") !== null;
    const canBuyAnnual = resolveRazorpayPlan(id, "annual") !== null;

    return {
      id,
      name: cfg?.name ?? DEFAULT_PRICING_CONFIG.plans.find((p) => p.id === id)?.name ?? id,
      priceDisplay,
      wasPriceDisplay,
      savePercent,
      features,
      videoLimit: ents.videoLimit,
      analytics: ents.analytics,
      priorityModeration: ents.priorityModeration,
      verifiedBadge: ents.verifiedBadge,
      badge: cfg?.badge ?? null,
      summary: cfg?.summary ?? null,
      canBuyMonthly,
      canBuyAnnual,
      hasAnnual: annualPaise !== null,
      annualSavePercent,
      annualPriceDisplay: annualPaise ? `₹${(annualPaise / 100).toLocaleString("en-IN")}` : null,
      visible: cfg?.visible !== false,
    };
  }).filter((p) => p.visible !== false);

  return (
    <div className="w-full max-w-5xl mx-auto px-4 pb-8">
      <header className="pt-6 pb-4 text-center">
        <h1 className="text-3xl font-bold text-white mb-2">Choose your plan</h1>
        <p className="text-gray-400">
          Publish daily videos, get analytics, and access priority review.
          No hidden fees  -  cancel anytime from Settings.</p>
      </header>

      <div className="grid gap-6 mb-12">
        {plans.map((plan) => (
          <article
            key={plan.id}
            className="bg-[#18191F] rounded-xl p-6 border border-[#2a2a2a] hover:border-[#C93E17]/30 transition-colors"
          >
            <div className="flex items-start justify-between mb-3">
              <h2 className="text-2xl font-semibold text-white">{plan.name}</h2>
              {plan.badge && (
                <span className="bg-[#C93E17] text-white text-xs font-medium px-2 py-1 rounded-full">
                  {plan.badge}
                </span>
              )}
            </div>

            {plan.summary && (
              <p className="text-gray-400 text-sm mb-4">{plan.summary}</p>
            )}

            <div className="mb-5">
              <div className="text-3xl font-bold text-white mb-1">
                {plan.priceDisplay}
              </div>
              {plan.wasPriceDisplay && (
                <div className="flex items-center gap-2 text-sm text-gray-500">
                  <span className="line-through">{plan.wasPriceDisplay}</span>
                  {plan.savePercent && (
                    <span className="text-success font-medium">Save {plan.savePercent}%</span>
                  )}
                </div>
              )}
              {plan.hasAnnual && plan.annualSavePercent && (
                <div className="text-xs text-gray-500 mt-1">
                  {plan.annualSavePercent}% off when you pay yearly  - {' '}
                  {plan.annualPriceDisplay}
                </div>
              )}
            </div>

            <ul className="text-sm text-gray-300 mb-6 space-y-2">
              {plan.features.map((f, i) => (
                <li key={i} className="flex items-center">
                  <Check size={14} className="text-success mr-2 flex-shrink-0" />
                  {f}
                </li>
              ))}
            </ul>

            <div className="pt-4 border-t border-[#2a2a2a]">
              {plan.id === "ELITE" ? (
                <div className="text-center text-gray-400 text-sm py-2">
                  Elite is available by invitation only after review.
                  <div className="mt-3">
                    <Link
                      href="/settings/billing?intent=creator"
                      className="inline-flex items-center gap-2 text-[#C93E17] hover:text-[#C93E17]/90 font-medium"
                    >
                      Request an invitation
                    </Link>
                  </div>
                </div>
              ) : plan.id === "FREE" ? (
                // BUG-005: FREE is never purchasable, so it fell through to
                // the outage-style fallback ("Temporarily unavailable") on a
                // page whose job is presenting the free tier as the entry
                // point. It is not unavailable  -  it ships with every
                // account  -  so say that and send the visitor to signup.
                <Link
                  href="/signup"
                  className="inline-flex items-center justify-center w-full py-2 rounded-lg font-medium
                    text-white bg-[#C93E17] hover:bg-[#C93E17]/90 transition-colors"
                >
                  Included with every account
                </Link>
              ) : plan.canBuyMonthly || plan.canBuyAnnual ? (
                <Link
                  href="/settings"
                  className="inline-flex items-center justify-center gap-2 w-full py-2 rounded-lg font-medium
                    text-white bg-[#C93E17] hover:bg-[#C93E17]/90 transition-colors"
                >
                  Get {plan.name}
                  <ShoppingCart size={16} />
                </Link>
              ) : (
                <div className="text-center text-gray-500 text-sm py-2">
                  Temporarily unavailable
                </div>
              )}
            </div>
          </article>
        ))}
      </div>

      <footer className="text-center text-xs text-gray-500 mb-6">
        <p>
          All prices in Indian Rupees. Payments processed securely through Razorpay.
          <br />
          By continuing, you agree to our Terms and Privacy Policy.
        </p>
      </footer>
    </div>
  );
}