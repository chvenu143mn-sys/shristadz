import { type Metadata } from "next";
import Link from "next/link";
import { Check } from "lucide-react";
import { resolveRazorpayPlan } from "@/lib/razorpay";
import { getPricingConfig, DEFAULT_PRICING_CONFIG } from "@/lib/pricing-config";
import { PLAN_ORDER, planEntitlements } from "@/lib/entitlements";
import { STANDARD_PRICE_PAISE } from "@/lib/plan-presentation";
import "./pricing.css";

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

/** One cell of the capability matrix: a check, a dash, or a value. */
function MatrixCell({ value }: { value: string | boolean }) {
  if (value === false) {
    return (
      <span className="pr-mxMark">
        <span aria-hidden="true">–</span>
        <span className="pr-mxSr">Not included</span>
      </span>
    );
  }
  if (value === true) {
    return (
      <span className="pr-mxMark pr-mxMark--on">
        <Check aria-hidden="true" />
        <span className="pr-mxSr">Included</span>
      </span>
    );
  }
  return <span className="pr-mxVal">{value}</span>;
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

    const name =
      cfg?.name ?? DEFAULT_PRICING_CONFIG.plans.find((p) => p.id === id)?.name ?? id;

    return {
      id,
      name,
      shortName: name.replace(/^Creator\s+/, ""),
      priceDisplay,
      priceIsText: isFree || isElite,
      unit: isFree || isElite ? null : "per month",
      wasPriceDisplay,
      savePercent,
      features,
      videoLimit: ents.videoLimit,
      dealLimit: ents.dealLimit,
      maxResolution: ents.maxResolution,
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

  const matrix: { label: string; cells: (string | boolean)[] }[] = [
    {
      label: "Videos per month",
      cells: plans.map((p) => p.videoLimit.toLocaleString("en-IN")),
    },
    {
      label: "Deals per month",
      cells: plans.map((p) => (p.dealLimit > 0 ? p.dealLimit.toLocaleString("en-IN") : false)),
    },
    {
      label: "Max upload",
      cells: plans.map((p) => p.maxResolution),
    },
    {
      label: "Review queue",
      cells: plans.map((p) => (p.priorityModeration ? "Priority" : "Standard")),
    },
    { label: "Analytics", cells: plans.map((p) => p.analytics) },
    { label: "Verified badge", cells: plans.map((p) => p.verifiedBadge) },
    { label: "Annual price", cells: plans.map((p) => p.annualPriceDisplay ?? false) },
  ];

  return (
    <div className="pr-root">
      <div className="pr-shell">
        <header className="pr-head">
          <h1 className="pr-h1">Choose your plan</h1>
          <p className="pr-sub">
            Publish daily videos, get analytics, and access priority review. No hidden fees,
            cancel anytime from Settings.
          </p>
        </header>

        <div className="pr-plans">
          {plans.map((plan) => {
            const featured = plan.badge !== null;
            return (
              <article
                key={plan.id}
                className={`pr-plan${featured ? " pr-plan--feat" : ""}`}
                aria-labelledby={`pr-plan-${plan.id}`}
              >
                {plan.badge && <span className="pr-planFlag">{plan.badge}</span>}

                <div className="pr-planTop">
                  <h2 id={`pr-plan-${plan.id}`} className="pr-planName">
                    {plan.name}
                  </h2>
                </div>

                {plan.summary && <p className="pr-planNote">{plan.summary}</p>}

                <div className="pr-price">
                  <span
                    className={`pr-priceNum${plan.priceIsText ? " pr-priceNum--text" : ""}`}
                  >
                    {plan.priceDisplay}
                  </span>
                  {plan.unit && <small className="pr-pricePer">{plan.unit}</small>}
                  {plan.wasPriceDisplay && (
                    <s className="pr-priceWas">{plan.wasPriceDisplay}</s>
                  )}
                </div>

                {plan.savePercent !== null && (
                  <p className="pr-planSave">Save {plan.savePercent}%</p>
                )}

                {plan.hasAnnual && plan.annualSavePercent && (
                  <p className="pr-priceNote">
                    {plan.annualSavePercent}% off when you pay yearly ·{" "}
                    {plan.annualPriceDisplay}
                  </p>
                )}

                <ul className="pr-planFeats">
                  {plan.features.map((f) => (
                    <li key={f} className="pr-planFeat">
                      <Check aria-hidden="true" />
                      {f}
                    </li>
                  ))}
                </ul>

                <div className="pr-planFoot">
                  {plan.id === "ELITE" ? (
                    <>
                      <p className="pr-eliteNote">
                        Elite is available by invitation only after review.
                      </p>
                      <Link
                        href="/settings/billing?intent=creator"
                        className="pr-cta pr-cta--ghost"
                      >
                        Request an invitation
                      </Link>
                    </>
                  ) : plan.id === "FREE" ? (
                    // BUG-005: FREE is never purchasable, so it fell through to
                    // the outage-style fallback ("Temporarily unavailable") on a
                    // page whose job is presenting the free tier as the entry
                    // point. It is not unavailable  -  it ships with every
                    // account  -  so say that and send the visitor to signup.
                    <Link href="/signup" className="pr-cta pr-cta--ghost">
                      Included with every account
                    </Link>
                  ) : plan.canBuyMonthly || plan.canBuyAnnual ? (
                    <Link
                      href="/settings"
                      className={`pr-cta ${featured ? "pr-cta--accent" : "pr-cta--ink"}`}
                    >
                      Get {plan.name}
                    </Link>
                  ) : (
                    <p className="pr-planUnavailable">Temporarily unavailable</p>
                  )}
                </div>
              </article>
            );
          })}
        </div>

        <section className="pr-mx" aria-labelledby="pr-mx-title">
          <h2 id="pr-mx-title" className="pr-mxHead">
            What you get
          </h2>
          <table className="pr-mxTable">
            <thead>
              <tr>
                <th scope="col">Feature</th>
                {plans.map((plan) => (
                  <th key={plan.id} scope="col">
                    <span aria-hidden="true">{plan.shortName}</span>
                    <span className="pr-mxSr">{plan.name}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {matrix.map((row) => (
                <tr key={row.label}>
                  <th scope="row">{row.label}</th>
                  {row.cells.map((cell, i) => (
                    <td key={plans[i].id}>
                      <MatrixCell value={cell} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="pr-faq" aria-labelledby="pr-faq-title">
          <h2 id="pr-faq-title" className="pr-faqTitle">
            The part people ask about
          </h2>
          <dl className="pr-faqList">
            <div className="pr-faqItem">
              <dt className="pr-faqQ">Does paying change the feed?</dt>
              <dd className="pr-faqA">
                No. Ranking never sees your plan. A paid review is marked, not boosted.
              </dd>
            </div>
            <div className="pr-faqItem">
              <dt className="pr-faqQ">Can I cancel whenever?</dt>
              <dd className="pr-faqA">
                Yes, from Billing. It runs to the end of the month and nothing is deleted.
              </dd>
            </div>
            <div className="pr-faqItem">
              <dt className="pr-faqQ">Refunds?</dt>
              <dd className="pr-faqA">
                Full refund within 7 days if you have not used a paid feature.
              </dd>
            </div>
          </dl>
        </section>

        <footer className="pr-fine">
          <p>
            All prices in Indian Rupees. Payments processed securely through Razorpay.
            <br />
            By continuing, you agree to our Terms and Privacy Policy.
          </p>
        </footer>
      </div>
    </div>
  );
}
