"use client";

import { Check } from "lucide-react";
import type { PlanId } from "@/lib/entitlements/types";
import { PlanRank } from "@/lib/entitlements/types";
import { planDisplayName, annualPerMonth, rupees, TIER_FOR } from "@/lib/plan-presentation";
import type { PlanOffer } from "@/lib/plan-presentation";
import type { BillingCycle } from "@/lib/pricing-types";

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

  return (
    <div className="st-priceGrid">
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
        const per = showAnnual ? "per year" : card.cadence;
        const perMonthHint =
          showAnnual && card.annualPricePaise
            ? `≈ ${rupees(annualPerMonth(card.annualPricePaise))}/month`
            : null;

        const saveLabel =
          showAnnual && card.annualSavePercent !== null
            ? `Save ${card.annualSavePercent}% vs paying monthly`
            : !showAnnual && card.savePercent !== null
              ? `Save ${card.savePercent}% at the launch price`
              : null;

        const isCheckingOut = isCheckingOutCard(card.id);

        return (
          <article
            key={card.id}
            className={`st-priceTier ${isTarget && !isCurrent ? "st-priceTier--target" : ""} ${
              isCurrent ? "st-priceTier--current" : ""
            }`}
            onClick={() => {
              if (canAct) {
                onSelectPlan(card.id);
              }
            }}
            style={{ cursor: canAct ? "pointer" : "default" }}
          >
            {isTarget && !isCurrent && card.badge && (
              <span className="st-priceTierBadge">{card.badge}</span>
            )}

            <div className="st-priceTierHead">
              <h3 className="st-priceTierName">{card.nameOverride ?? card.name}</h3>
              {isCurrent && (
                <span className="st-planStatus st-planStatus--ok" style={{ fontSize: 11, height: 22 }}>
                  Current
                </span>
              )}
            </div>
            <p className="st-priceTierFor">{card.summary ?? TIER_FOR[card.id as keyof typeof TIER_FOR]}</p>

            <div className="st-priceAmount">
              {card.wasPrice && (
                <span className="st-priceWas">{card.wasPrice}</span>
              )}
              <span className="st-priceNum">{amount}</span>
              <span className="st-pricePer">{per}</span>
            </div>
            {perMonthHint && <p className="st-pricePerMonth">{perMonthHint}</p>}
            {!showAnnual && !isCurrent && introHints[card.id] && (
              <p className="st-priceIntro" style={{ margin: "9px 0 0" }}>
                First month {rupees(introHints[card.id]!.firstPaise)} via UPI AutoPay, then {rupees(introHints[card.id]!.thenPaise)}/month
              </p>
            )}
            {saveLabel && (
              <span className="st-priceSave">
                <span>↓</span> {saveLabel}
              </span>
            )}
            {showAnnual && card.annualSavePercent !== null && !isCurrent && (
              <span className="st-priceSave st-priceSave--annual">
                {card.annualSavePercent}% off  -  two months free
              </span>
            )}

            <ul className="st-priceList">
              {card.features.map((f) => (
                <li key={f} className="st-priceItem">
                  <Check size={15} strokeWidth={2.5} aria-hidden />
                  <span>{f}</span>
                </li>
              ))}
            </ul>

            {canAct ? (
              <div className="st-priceTierCta">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onCheckout(card.id);
                  }}
                  disabled={purchaseInFlight || planChangePlan === card.id}
                  className="st-btn st-btn--primary"
                >
                  {isCheckingOut
                    ? "Starting…"
                    : planChangePlan === card.id
                      ? "Updating…"
                      : isEntitled
                        ? `Switch to ${card.nameOverride ?? card.name}`
                        : config.ctaLabel}
                </button>
                {isTarget && (
                  <p className="st-priceTierHint" style={{ textAlign: "center" }}>
                    {config.ctaReassurance}
                  </p>
                )}
              </div>
            ) : (
              !isCurrent && (
                <p className="st-priceTierNote" style={{ marginTop: "auto", paddingTop: 22 }}>
                  {card.id === "ELITE"
                    ? "By invitation only"
                    : card.id === "FREE"
                      ? "Included on every account"
                      : "Included in your current plan"}
                </p>
              )
            )}
          </article>
        );
      })}
    </div>
  );
}