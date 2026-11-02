"use client";

import type { PlanId } from "@/lib/entitlements/types";
import { planDisplayName } from "@/lib/plan-presentation";
import type { PlanOffer } from "@/lib/plan-presentation";
import type { BillingCycle } from "@/lib/pricing-types";
import { Sparkles } from "lucide-react";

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
  if (purchaseState.kind === "success") {
    return (
      <section className="st-priceCurrent" role="status">
        <div className="st-priceCurrentTop">
          <div>
            <h2 className="st-priceCurrentName">Your plan is active</h2>
            <p className="st-priceCurrentMeta">
              {purchaseState.status === "mandate"
                ? "Approve the UPI mandate in your banking app and your plan activates automatically."
                : "Your subscription is active  -  the plan card below now reflects your live plan."}
            </p>
          </div>
          <button
            type="button"
            className="st-btn st-btn--secondary st-btn--sm"
            onClick={() => { window.location.reload(); }}
          >
            Go to billing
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
          <h2 className="st-processingTitle">Starting checkout…</h2>
          <p className="st-processingText">
            Opening the payment page for {planDisplayName(purchaseState.plan)}  - 
            {effectiveCycle === "annual" ? "yearly" : "monthly"}.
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
          <h2 className="st-processingTitle">Payment received  -  confirming your plan</h2>
          <p className="st-processingText">
            Confirmation can take a little time. If your plan doesn&apos;t activate shortly,
            the webhook will complete it automatically.
          </p>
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
          <h2 className="st-dunTitle">Payment received  -  confirmation delayed</h2>
          <p className="st-dunText">
            Your payment was received but confirmation is delayed. Your plan activates
            automatically once the webhook lands. No need to retry.
          </p>
        </div>
      </section>
    );
  }

  void planDisplayName;
  return null;
}
