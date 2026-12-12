"use client";

import { Check } from "lucide-react";
import type { PlanId } from "@/lib/entitlements/types";
import { PlanRank } from "@/lib/entitlements/types";
import { planDisplayName, annualPerMonth, rupees, TIER_FOR } from "@/lib/plan-presentation";
import type { PlanOffer } from "@/lib/plan-presentation";
import type { BillingCycle } from "@/lib/pricing-types";
import { useContent } from "@/lib/use-content";

interface PlanGridProps {
  plans: PlanOffer[];
  purchasable: Record<PlanId, { monthly: boolean; annual: boolean }>;
  introHints: Record<PlanId, { firstPaise: number; thenPaise: number } | null>;
  cycle: BillingCycle;
  effectiveCycle: BillingCycle;
  plan: PlanId;
  isEntitled: boolean;
  isHighest: boolean;
  purchaseInFlight: boolean;
  /** Plan currently being changed via /api/billing/plan-change; shows "Updating…" on that card. */
  planChangePlan: PlanId | null;
  checkoutError: string | null | null;
  onCheckout: (plan: PlanId) => void;
  isCheckingOutCard: (cardId: PlanId) => boolean;
  config: {
    ctaLabel: string;
    targetPlan: PlanId;
    ctaReassurance: string;
  };
}

interface PlanGridInternalProps extends PlanGridProps {
  selectedPlan: PlanId;
  onSelectPlan: (plan: PlanId) => void;
}

export function PlanGrid({
  plans,
  purchasable,
  introHints,
  cycle,
  effectiveCycle,
  plan,
  isEntitled,
  isHighest,
  purchaseInFlight,
  planChangePlan,
  onCheckout,
  isCheckingOutCard,
  config,
  selectedPlan,
  onSelectPlan,
}: PlanGridInternalProps) {
  function sellable(cardId: PlanId, c: BillingCycle): boolean {
    if (cardId === "FREE" || cardId === "ELITE") return false;
    return purchasable[cardId]?.[c === "annual" ? "annual" : "monthly"] ?? false;
  }

  const displayPlans = isEntitled
    ? plans.filter((p) => p.id !== "ELITE" && PlanRank[p.id] >= PlanRank[plan])
    : plans.filter((p) => p.id !== "ELITE");

  const { entries: t } = useContent({
    "billing.current": "Current",
    "billing.per_year": "per year",
    "billing.per_month_hint": "≈ {amount}/month",
    "billing.save_annual": "Save {percent}% vs paying monthly",
    "billing.save_launch": "Save {percent}% at the launch price",
    "billing.intro_hint": "First month {first} via UPI AutoPay, then {then}/month",
    "billing.annual_discount": "{percent}% off - two months free",
    "billing.starting": "Starting…",
    "billing.updating": "Updating…",
    "billing.switch_to": "Switch to {plan}",
    "billing.invite_only": "By invitation only",
    "billing.included_every": "Included on every account",
    "billing.included_current": "Included in your current plan",
  });

  return (
    <div className="bl-plans">
      {displayPlans.map((card) => {
        const isCurrent = card.id === plan;
        const isTarget = card.id === selectedPlan;
        const annualAvailable = sellable(card.id, "annual");
        const useAnnual = effectiveCycle === "annual" && annualAvailable && card.hasAnnual;

        const canAct =
          !isHighest &&
          card.id !== "FREE" &&
          card.id !== "ELITE" &&
          PlanRank[card.id] > PlanRank[plan] &&
          sellable(card.id, effectiveCycle);

        const showAnnual = useAnnual && card.annualPricePaise !== null && card.annualPricePaise !== undefined;
        const amount = showAnnual ? rupees(card.annualPricePaise!) : card.price;
        const per = showAnnual ? t["billing.per_year"] : card.cadence;
        const perMonthHint =
          showAnnual && card.annualPricePaise
            ? t["billing.per_month_hint"].replace("{amount}", rupees(annualPerMonth(card.annualPricePaise)))
            : null;

        const saveLabel =
          showAnnual && card.annualSavePercent !== null
            ? t["billing.save_annual"].replace("{percent}", String(card.annualSavePercent))
            : !showAnnual && card.savePercent !== null
              ? t["billing.save_launch"].replace("{percent}", String(card.savePercent))
              : null;

        const isCheckingOut = isCheckingOutCard(card.id);

        return (
          <article
            key={card.id}
            className={`bl-plan ${isTarget && !isCurrent ? "bl-plan--target" : ""} ${
              isCurrent ? "bl-plan--current" : ""
            } ${canAct ? "bl-plan--pickable" : ""}`}
            onClick={() => {
              if (canAct) {
                onSelectPlan(card.id);
              }
            }}
          >
            {isTarget && !isCurrent && card.badge && (
              <span className="bl-planFlag">{card.badge}</span>
            )}

            <div className="bl-planHead">
              <h3 className="bl-planName">{card.nameOverride ?? card.name}</h3>
              {isCurrent && <span className="bl-planCurrent">{t["billing.current"]}</span>}
            </div>
            <p className="bl-planFor">{card.summary ?? TIER_FOR[card.id as keyof typeof TIER_FOR]}</p>

            <div className="bl-price">
              {card.wasPrice && (
                <span className="bl-priceWas">{card.wasPrice}</span>
              )}
              <span className="bl-priceNum">{amount}</span>
              <span className="bl-pricePer">{per}</span>
            </div>
            {perMonthHint && <p className="bl-priceNote">{perMonthHint}</p>}
            {!showAnnual && !isCurrent && introHints[card.id] && (
              <p className="bl-priceNote">
                {t["billing.intro_hint"]
                  .replace("{first}", rupees(introHints[card.id]!.firstPaise))
                  .replace("{then}", rupees(introHints[card.id]!.thenPaise))}
              </p>
            )}
            {saveLabel && (
              <span className="bl-planSave">
                <span aria-hidden>↓</span> {saveLabel}
              </span>
            )}
            {showAnnual && card.annualSavePercent !== null && !isCurrent && (
              <span className="bl-planSave bl-planSave--quiet">
                {t["billing.annual_discount"].replace("{percent}", String(card.annualSavePercent))}
              </span>
            )}

            <ul className="bl-planList">
              {card.features.map((f) => (
                <li key={f} className="bl-planItem">
                  <Check size={15} strokeWidth={2.5} aria-hidden />
                  <span>{f}</span>
                </li>
              ))}
            </ul>

            {canAct ? (
              <div className="bl-planCta">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onCheckout(card.id);
                  }}
                  disabled={purchaseInFlight || planChangePlan === card.id}
                  className="bl-btn bl-btn--primary bl-btn--full"
                >
                  {isCheckingOut
                    ? t["billing.starting"]
                    : planChangePlan === card.id
                      ? t["billing.updating"]
                      : isEntitled
                        ? t["billing.switch_to"].replace("{plan}", card.nameOverride ?? card.name)
                        : config.ctaLabel}
                </button>
                {isTarget && <p className="bl-planHint">{config.ctaReassurance}</p>}
              </div>
            ) : (
              !isCurrent && (
                <p className="bl-planFoot">
                  {card.id === "ELITE"
                    ? t["billing.invite_only"]
                    : card.id === "FREE"
                      ? t["billing.included_every"]
                      : t["billing.included_current"]}
                </p>
              )
            )}
          </article>
        );
      })}
    </div>
  );
}