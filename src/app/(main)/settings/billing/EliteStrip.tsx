"use client";

import type { PlanOffer } from "@/lib/plan-presentation";
import { TIER_FOR } from "@/lib/plan-presentation";

interface EliteStripProps {
  plans: PlanOffer[];
}

export function EliteStrip({ plans }: EliteStripProps) {
  const elitePlan = plans.find((p) => p.id === "ELITE");
  if (!elitePlan) return null;

  return (
    <section className="st-priceCurrent" aria-label="Elite plan">
      <div className="st-priceCurrentTop">
        <div>
          <h3 className="st-priceCurrentName" style={{ fontSize: 18 }}>{elitePlan.nameOverride ?? elitePlan.name}</h3>
          <p className="st-priceCurrentMeta">
            {(elitePlan.summary ?? TIER_FOR.ELITE).split(".")[0]}. By invitation — keep earning to qualify.
          </p>
        </div>
        <a
          href="mailto:support@getnayi.com?subject=Elite%20invite%20request"
          className="st-btn st-btn--primary st-btn--sm"
          style={{ flexShrink: 0 }}
        >
          Request an invite
        </a>
      </div>
    </section>
  );
}
