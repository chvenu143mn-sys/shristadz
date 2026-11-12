"use client";

import { CircleCheck } from "lucide-react";
import type { PlanOffer } from "@/lib/plan-presentation";
import { useContent } from "@/lib/use-content";

/**
 * Plan detail for a visitor who cannot buy yet.
 *
 * Deliberately inert: no cycle switcher, no Buy button, no checkout handler  -
 * the whole surface reads like a page, not a storefront. Each paid plan gets
 * its own heading so the two are compared side by side rather than swallowed
 * into one card, and the footnote says plainly what unlocks and when, instead
 * of leaving someone to click a button that would only fail approval later.
 */
export function ReadOnlyPlans({ plans }: { plans: PlanOffer[] }) {
  const { entries: t } = useContent({
    "billing.ro_title": "Plans",
    "billing.ro_standard": "standard",
    "billing.ro_note":
      "These prices are shown for reference. Payment opens as soon as your application is approved - you are never charged before then.",
  });
  const paid = plans.filter((p) => p.id !== "FREE");
  if (paid.length === 0) return null;

  return (
    <section className="st-roPlans" aria-labelledby="st-roPlans-title">
      <h2 id="st-roPlans-title" className="st-roPlansTitle">
        {t["billing.ro_title"]}
      </h2>

      <div className="st-roPlansList">
        {paid.map((plan) => (
          <article key={plan.id} className="st-roPlan">
            <h3 className="st-roPlanName">{plan.nameOverride ?? plan.name}</h3>
            {plan.badge && <span className="st-roPlanBadge">{plan.badge}</span>}

            <p className="st-roPlanPrice">
              <span className="st-roPlanAmount">{plan.price}</span>
              <span className="st-roPlanCadence">/{plan.cadence}</span>
            </p>

            {plan.wasPrice && <p className="st-roPlanWas">{plan.wasPrice} {t["billing.ro_standard"]}</p>}
            {plan.summary && <p className="st-roPlanSummary">{plan.summary}</p>}

            <ul className="st-roPlanFeatures">
              {plan.features.slice(0, 6).map((feature) => (
                <li key={feature} className="st-roPlanFeature">
                  <CircleCheck size={14} strokeWidth={2} aria-hidden />
                  <span>{feature}</span>
                </li>
              ))}
            </ul>
          </article>
        ))}
      </div>

      <p className="st-roPlansNote">{t["billing.ro_note"]}</p>
    </section>
  );
}
