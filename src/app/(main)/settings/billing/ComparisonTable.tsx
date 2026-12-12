"use client";

import { Check } from "lucide-react";
import type { PlanId } from "@/lib/entitlements/types";
import type { PlanOffer } from "@/lib/plan-presentation";
import { useContent } from "@/lib/use-content";

interface ComparisonTableProps {
  plans: PlanOffer[];
  currentPlan: PlanId;
}

export function ComparisonTable({ plans, currentPlan }: ComparisonTableProps) {
  const { entries: t } = useContent({
    "billing.compare_head": "Compare plans in detail",
    "billing.compare_feature": "Feature",
    "billing.compare_videos": "Videos per month",
    "billing.compare_quality": "Max upload quality",
    "billing.compare_priority": "Priority review",
    "billing.compare_analytics": "Creator analytics",
    "billing.compare_verified": "Verified badge",
  });
  const visiblePlans = plans.filter((p) => p.id !== "ELITE");

  return (
    <div className="bl-cmp">
      <h3 className="bl-cmpHead">{t["billing.compare_head"]}</h3>
      <div className="bl-cmpScroll">
        <table className="bl-cmpTable">
          <thead>
            <tr>
              <th scope="col">{t["billing.compare_feature"]}</th>
              {visiblePlans.map((c) => (
                <th key={c.id} scope="col" className={c.id === currentPlan ? "bl-cmpCurrent" : ""}>
                  {c.nameOverride ?? c.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">{t["billing.compare_videos"]}</th>
              {visiblePlans.map((c) => (
                <td key={c.id} className={c.id === currentPlan ? "bl-cmpCurrent" : ""}>
                  {c.videoLimit.toLocaleString("en-IN")}
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row">{t["billing.compare_quality"]}</th>
              {visiblePlans.map((c) => (
                <td key={c.id} className={c.id === currentPlan ? "bl-cmpCurrent" : ""}>
                  {c.maxResolution}
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row">{t["billing.compare_priority"]}</th>
              {visiblePlans.map((c) => (
                <td key={c.id} className={c.id === currentPlan ? "bl-cmpCurrent" : ""}>
                  <Mark on={c.priorityModeration} />
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row">{t["billing.compare_analytics"]}</th>
              {visiblePlans.map((c) => (
                <td key={c.id} className={c.id === currentPlan ? "bl-cmpCurrent" : ""}>
                  <Mark on={c.analytics} />
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row">{t["billing.compare_verified"]}</th>
              {visiblePlans.map((c) => (
                <td key={c.id} className={c.id === currentPlan ? "bl-cmpCurrent" : ""}>
                  <Mark on={c.verifiedBadge} />
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Mark({ on }: { on: boolean }) {
  return (
    <span className={`bl-cmpMark${on ? " bl-cmpMark--on" : ""}`}>
      {on ? <Check size={15} strokeWidth={2.5} /> : " - "}
    </span>
  );
}
