"use client";

import { Check } from "lucide-react";
import type { PlanId } from "@/lib/entitlements/types";
import type { PlanOffer } from "@/lib/plan-presentation";

interface ComparisonTableProps {
  plans: PlanOffer[];
  currentPlan: PlanId;
}

export function ComparisonTable({ plans, currentPlan }: ComparisonTableProps) {
  const visiblePlans = plans.filter((p) => p.id !== "ELITE");

  return (
    <div className="st-cmp">
      <h3 className="st-cmpHead">Compare plans in detail</h3>
      <div className="st-cmpScroll">
        <table className="st-cmpTable">
          <thead>
            <tr>
              <th scope="col">Feature</th>
              {visiblePlans.map((c) => (
                <th key={c.id} scope="col" className={c.id === currentPlan ? "st-cmpCurrent" : ""}>
                  {c.nameOverride ?? c.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">Videos per month</th>
              {visiblePlans.map((c) => (
                <td key={c.id} className={c.id === currentPlan ? "st-cmpCurrent" : ""}>
                  {c.videoLimit.toLocaleString("en-IN")}
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row">Max upload quality</th>
              {visiblePlans.map((c) => (
                <td key={c.id} className={c.id === currentPlan ? "st-cmpCurrent" : ""}>
                  {c.maxResolution}
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row">Priority review</th>
              {visiblePlans.map((c) => (
                <td key={c.id} className={c.id === currentPlan ? "st-cmpCurrent" : ""}>
                  <Mark on={c.priorityModeration} />
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row">Creator analytics</th>
              {visiblePlans.map((c) => (
                <td key={c.id} className={c.id === currentPlan ? "st-cmpCurrent" : ""}>
                  <Mark on={c.analytics} />
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row">Verified badge</th>
              {visiblePlans.map((c) => (
                <td key={c.id} className={c.id === currentPlan ? "st-cmpCurrent" : ""}>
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
    <span className={`st-cmpMark${on ? " st-cmpMark--on" : ""}`}>
      {on ? <Check size={15} strokeWidth={2.5} /> : " - "}
    </span>
  );
}