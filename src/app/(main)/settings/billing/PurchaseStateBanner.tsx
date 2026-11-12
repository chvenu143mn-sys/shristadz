"use client";

import type { PlanId } from "@/lib/entitlements/types";
import { planDisplayName } from "@/lib/plan-presentation";
import type { PlanOffer } from "@/lib/plan-presentation";
import type { BillingCycle } from "@/lib/pricing-types";
import { Sparkles } from "lucide-react";
import { useContent } from "@/lib/use-content";

type PurchaseState =
  | { kind: "idle" }
  | { kind: "checkout_starting"; plan: PlanId }
  | { kind: "confirming" }
  | { kind: "success"; plan: PlanId; status: "confirmed" | "mandate" }
  | { kind: "payment_failed" };

interface PurchaseStateBannerProps {
  purchaseState: PurchaseState;
  effectiveCycle: BillingCycle;
}

export function PurchaseStateBanner({ purchaseState, effectiveCycle }: PurchaseStateBannerProps) {
  const { entries: t } = useContent({
    "billing.success_title": "Your plan is active",
    "billing.success_mandate": "Approve the UPI mandate in your banking app and your plan activates automatically.",
    "billing.success_confirmed": "Your subscription is active - the plan card below now reflects your live plan.",
    "billing.go_billing": "Go to billing",
    "billing.checkout_starting": "Starting checkout…",
    "billing.checkout_opening": "Opening the payment page for {plan} - {cycle}.",
    "billing.cycle_yearly": "yearly",
    "billing.cycle_monthly": "monthly",
    "billing.confirming_title": "Payment received - confirming your plan",
    "billing.confirming_text":
      "Confirmation can take a little time. If your plan doesn't activate shortly, the webhook will complete it automatically.",
    "billing.failed_title": "Payment received - confirmation delayed",
    "billing.failed_text":
      "Your payment was received but confirmation is delayed. Your plan activates automatically once the webhook lands. No need to retry.",
  });

  if (purchaseState.kind === "success") {
    return (
      <section className="st-priceCurrent" role="status">
        <div className="st-priceCurrentTop">
          <div>
            <h2 className="st-priceCurrentName">{t["billing.success_title"]}</h2>
            <p className="st-priceCurrentMeta">
              {purchaseState.status === "mandate"
                ? t["billing.success_mandate"]
                : t["billing.success_confirmed"]}
            </p>
          </div>
          <button
            type="button"
            className="st-btn st-btn--secondary st-btn--sm"
            onClick={() => { window.location.reload(); }}
          >
            {t["billing.go_billing"]}
          </button>
        </div>
      </section>
    );
  }

  if (purchaseState.kind === "checkout_starting") {
    return (
      <section className="st-processing" role="status" aria-live="polite">
        <div className="st-processingIcon">
          <Sparkles size={18} strokeWidth={2} aria-hidden />
        </div>
        <div className="st-processingBody">
          <h2 className="st-processingTitle">{t["billing.checkout_starting"]}</h2>
          <p className="st-processingText">
            {t["billing.checkout_opening"]
              .replace("{plan}", planDisplayName(purchaseState.plan))
              .replace("{cycle}", effectiveCycle === "annual" ? t["billing.cycle_yearly"] : t["billing.cycle_monthly"])}
          </p>
        </div>
      </section>
    );
  }

  if (purchaseState.kind === "confirming") {
    return (
      <section className="st-processing" role="status" aria-live="polite">
        <div className="st-processingIcon">
          <Sparkles size={18} strokeWidth={2} aria-hidden />
        </div>
        <div className="st-processingBody">
          <h2 className="st-processingTitle">{t["billing.confirming_title"]}</h2>
          <p className="st-processingText">{t["billing.confirming_text"]}</p>
        </div>
      </section>
    );
  }

  if (purchaseState.kind === "payment_failed") {
    return (
      <section className="st-dun" role="status" aria-live="polite">
        <div className="st-dunIcon">
          <Sparkles size={20} strokeWidth={2} aria-hidden />
        </div>
        <div className="st-dunBody">
          <h2 className="st-dunTitle">{t["billing.failed_title"]}</h2>
          <p className="st-dunText">{t["billing.failed_text"]}</p>
        </div>
      </section>
    );
  }

  void planDisplayName;
  void (null as unknown as PlanOffer);
  return null;
}
