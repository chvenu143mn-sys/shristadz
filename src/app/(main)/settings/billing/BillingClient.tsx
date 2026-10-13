"use client";

import { useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/lib/ui/Toast";
import { useBack } from "@/hooks/useBack";
import {
  ChevronLeft,
  Shield,
  Smartphone,
  CalendarX,
} from "lucide-react";
import type { Entitlements, PlanId, Subscription } from "@/lib/entitlements/types";
import { PLAN_ORDER } from "@/lib/entitlements/types";
import { PlanRank } from "@/lib/entitlements/types";
import {
  STATUS_LABELS,
  planDisplayName,
  type PlanOffer,
} from "@/lib/plan-presentation";
import type { BillingCycle } from "@/lib/pricing-types";
import { CreatorApplication } from "@/features/settings/CreatorApplication";
import { PurchaseStateBanner } from "./PurchaseStateBanner";
import { CurrentPlanHero } from "./CurrentPlanHero";
import { PlanGrid } from "./PlanGrid";
import { ComparisonTable } from "./ComparisonTable";
import { EliteStrip } from "./EliteStrip";
import { RazorpayWindow, loadCheckoutJs } from "@/lib/razorpay-checkout";
import "@/features/settings/settings.css";

export interface BillingClientProps {
  subscription: Subscription;
  entitlements: Entitlements;
  quota: { used: number; limit: number; remaining: number };
  plans: PlanOffer[];
  purchasable: Record<PlanId, { monthly: boolean; annual: boolean }>;
  introHints: Record<PlanId, { firstPaise: number; thenPaise: number } | null>;
  prefill: { name: string | null; email: string };
  config: {
    eyebrow: string;
    headline: string;
    subhead: string;
    ctaLabel: string;
    targetPlan: PlanId;
    ctaReassurance: string;
    defaultCycle: BillingCycle;
    annualNote: string;
  };
  intent: "creator" | null;
  isCreator: boolean;
  creatorSetupComplete: boolean;
  pendingCheckout: { planId: string | null; since: string | null } | null;
}

export type { PurchaseState };
type PurchaseState =
  | { kind: "idle" }
  | { kind: "checkout_starting"; plan: PlanId }
  | { kind: "confirming" }
  | { kind: "success"; plan: PlanId; status: "confirmed" | "mandate" }
  | { kind: "payment_failed" };

const FAQ: { q: string; a: string }[] = [
  { q: "Can I cancel whenever I want?", a: "Yes. No lock-in, no cancellation fee. Turn off auto-renew and your plan runs to the end of the period you already paid for." },
  { q: "How does the monthly payment work?", a: "You approve a UPI AutoPay mandate once, and Razorpay charges the same amount each cycle. Your plan never lapses because you forgot to renew." },
  { q: "What happens when I use my monthly uploads?", a: "Uploads pause until your allowance resets next month. Nothing is deleted. You can upgrade any time to raise the limit immediately." },
  { q: "Do I need to pay to sell through your videos?", a: "No. Product tags and store links work on every plan, including Free. Paying raises how much you can publish and unlocks analytics." },
  { q: "Is my payment information safe?", a: "Razorpay processes the payment and holds your card and UPI details. Card numbers never reach Getnayi's servers." },
];

const TRUST_ITEMS: { icon: React.ReactNode; label: string }[] = [
  { icon: <Shield size={14} strokeWidth={2} />, label: "Payments secured by Razorpay" },
  { icon: <Smartphone size={14} strokeWidth={2} />, label: "UPI AutoPay, cards, netbanking" },
  { icon: <CalendarX size={14} strokeWidth={2} />, label: "Cancel anytime" },
];

export default function BillingClient(props: BillingClientProps) {
  const router = useRouter();
  const { toast } = useToast();
  const goBack = useBack("/settings");

  const { plan, status, renewsAt } = props.subscription;
  const isEntitled = status === "ACTIVE" && plan !== "FREE";
  const isPaidLapsed = plan !== "FREE" && !isEntitled;
  const exhausted = props.quota.remaining === 0;

  const [cycle, setCycle] = useState<BillingCycle>(props.config.defaultCycle);
  const [selectedPlan, setSelectedPlan] = useState<PlanId>(props.config.targetPlan);
  const [purchaseState, setPurchaseState] = useState<PurchaseState>({ kind: "idle" });
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [applicationSubmitted, setApplicationSubmitted] = useState(false);

  function sellable(cardId: PlanId, c: BillingCycle): boolean {
    if (cardId === "FREE" || cardId === "ELITE") return false;
    return props.purchasable[cardId]?.[c === "annual" ? "annual" : "monthly"] ?? false;
  }

  const annualSellable = props.plans.some(
    (p) => p.id !== "FREE" && p.id !== "ELITE" && sellable(p.id, "annual")
  );
  const effectiveCycle: BillingCycle = annualSellable && cycle === "annual" ? "annual" : "monthly";
  const purchaseInFlight = purchaseState.kind !== "idle";

  const highestRank = Math.max(
    ...PLAN_ORDER.filter((p) => p !== "FREE" && p !== "ELITE").map((p) => PlanRank[p])
  );
  const isHighest = isEntitled && PlanRank[plan] >= highestRank;

  const title = props.isCreator || props.intent === "creator" ? "Creator & billing" : "Plan & billing";

  const handleCheckout = (targetPlanId: PlanId) => {
    setPurchaseState({ kind: "checkout_starting", plan: targetPlanId });
    setCheckoutError(null);
    void startCheckout(targetPlanId);
  };

  async function startCheckout(targetPlanId: PlanId) {
    try {
      const res = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId: targetPlanId, cycle: effectiveCycle }),
      });
      const body = await res.json();
      if (!res.ok) {
        setCheckoutError(body?.error?.message ?? "Could not start checkout");
        setPurchaseState({ kind: "idle" });
        return;
      }
      const subscriptionId = body.subscriptionId;
      const keyId = body.keyId;
      const checkoutUrl = body.checkoutUrl;
      if (!subscriptionId || !keyId) {
        window.location.href = checkoutUrl;
        return;
      }
      await loadCheckoutJs();
      const RazorpayCtor = (window as unknown as RazorpayWindow).Razorpay;
      if (!RazorpayCtor) {
        window.location.href = checkoutUrl;
        return;
      }
      const card = props.plans.find((p) => p.id === targetPlanId);
      const rzp = new RazorpayCtor({
        key: keyId,
        subscription_id: subscriptionId,
        name: "Getnayi",
        description: `${card?.nameOverride ?? card?.name ?? targetPlanId} — ${card?.price ?? ""}`.trim(),
        theme: { color: "#C93E17" },
        prefill: { name: props.prefill.name ?? "", email: props.prefill.email },
        handler: async (response: Record<string, string | undefined>) => {
          const { razorpay_payment_id, razorpay_subscription_id, razorpay_signature } = response;
          if (!razorpay_payment_id || !razorpay_subscription_id || !razorpay_signature) {
            window.location.href = checkoutUrl;
            return;
          }
          setPurchaseState({ kind: "confirming" });
          try {
            const vr = await fetch("/api/billing/verify", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ razorpay_payment_id, razorpay_subscription_id, razorpay_signature }),
            });
            const vj = await vr.json();
            if (vr.ok && vj.ok) {
              setPurchaseState({
                kind: "success",
                plan: targetPlanId,
                status: vj.subscriptionStatus === "authenticated" ? "mandate" : "confirmed",
              });
              toast(vj.subscriptionStatus === "authenticated" ? "Payment received. Your plan activates once the UPI mandate is approved." : "Payment received — your plan is activating");
              setTimeout(() => router.refresh(), 1500);
            } else {
              setPurchaseState({ kind: "payment_failed" });
              toast("Payment received — confirmation is delayed; your plan activates automatically.");
            }
          } catch {
            setPurchaseState({ kind: "payment_failed" });
            toast("Payment received — confirmation is delayed; your plan activates automatically.");
          }
        },
        modal: {
          ondismiss: () => {
            setPurchaseState({ kind: "idle" });
            toast("Checkout closed — you have not been charged.");
          },
        },
      } as any);
      rzp.open();
      setPurchaseState({ kind: "idle" });
    } catch {
      setPurchaseState({ kind: "idle" });
      setCheckoutError("Network error. Please try again.");
    }
  }

  // Helper to update application submitted state
  const handleApplicationSubmitted = useCallback(() => {
    setApplicationSubmitted(true);
  }, []);

  const isCheckingOutCard = (cardId: PlanId): boolean =>
    purchaseState.kind === "checkout_starting" && purchaseState.plan === cardId;

  return (
    <div className="st-root">
      <header className="st-topbar">
        <div className="st-topbar-left">
          <button type="button" onClick={goBack} aria-label="Back to settings" className="st-backbtn">
            <ChevronLeft size={22} strokeWidth={2} />
          </button>
          <h1 className="st-topbar-title">{title}</h1>
        </div>
      </header>

      <div className="st-shell st-price">
        <PurchaseStateBanner purchaseState={purchaseState} effectiveCycle={effectiveCycle} />

        {exhausted ? (
          <section className="st-priceHero">
            <span className="st-priceEyebrow">Out of uploads</span>
            <h2 className="st-priceH1">You&apos;ve used all your uploads this month.</h2>
            <p className="st-priceSub">Free resets next month. {planDisplayName(props.config.targetPlan)} gives you {props.entitlements.videoLimit} videos a month.</p>
          </section>
        ) : isPaidLapsed ? (
          <section className="st-priceHero">
            <span className="st-priceEyebrow">Payment incomplete</span>
            <h2 className="st-priceH1">Your paid features are paused.</h2>
            <p className="st-priceSub">Nothing was deleted. Reactivate and your analytics, priority review and upload allowance come straight back.</p>
          </section>
        ) : isEntitled ? null : (
          <section className="st-priceHero">
            <span className="st-priceEyebrow">{props.config.eyebrow}</span>
            <h2 className="st-priceH1">{props.config.headline}</h2>
            <p className="st-priceSub">{props.config.subhead}</p>
            <div className="st-priceHeroRule" />
          </section>
        )}

        {/* Current plan card for entitled users */}
        {isEntitled && !purchaseInFlight && (
          <CurrentPlanHero
            subscription={props.subscription}
            entitlements={props.entitlements}
            quota={props.quota}
          />
        )}

        {/* Cycle switcher for non-entitled users browsing upgrades */}
        {!purchaseInFlight && !isEntitled && annualSellable && (
          <div className="st-cycleWrap">
            <div className="st-cycle">
              <div className="st-cyclePill" data-annual={cycle === "annual"} />
              <button
                type="button"
                className={`st-cycleBtn ${cycle === "monthly" ? "st-cycleBtn--on" : ""}`}
                onClick={() => setCycle("monthly")}
              >
                Monthly
              </button>
              <button
                type="button"
                className={`st-cycleBtn ${cycle === "annual" ? "st-cycleBtn--on" : ""}`}
                onClick={() => setCycle("annual")}
              >
                Yearly
                {props.plans.find((p) => p.id === props.config.targetPlan)?.annualSavePercent && (
                  <span className="st-cycleSave">
                    −{props.plans.find((p) => p.id === props.config.targetPlan)?.annualSavePercent ?? 0}%
                  </span>
                )}
              </button>
            </div>
            {cycle === "annual" && props.config.annualNote && (
              <p className="st-cycleNote">{props.config.annualNote}</p>
            )}
          </div>
        )}

        {/* Plan grid for non-entitled users */}
        {!isEntitled && !purchaseInFlight && (
          <PlanGrid
            plans={props.plans}
            purchasable={props.purchasable}
            introHints={props.introHints}
            cycle={cycle}
            effectiveCycle={effectiveCycle}
            plan={plan}
            isEntitled={isEntitled}
            isHighest={isHighest}
            purchaseInFlight={purchaseInFlight}
            onCheckout={handleCheckout}
            isCheckingOutCard={isCheckingOutCard}
            checkoutError={checkoutError}
            config={props.config}
            selectedPlan={selectedPlan}
            onSelectPlan={setSelectedPlan}
          />
        )}

        {!isEntitled && !isEntitled && isHighest && (
          <p className="st-planNote" style={{ marginTop: 16 }}>
            You&apos;re on our highest plan — every paid feature is already unlocked.
          </p>
        )}

        {/* Elite strip */}
        {!purchaseInFlight && (
          <div className="st-eliteWrap">
            <EliteStrip plans={props.plans} />
          </div>
        )}

        {/* Comparison table */}
        {!purchaseInFlight && (
          <ComparisonTable plans={props.plans} currentPlan={plan} />
        )}

        {/* Trust strip */}
        <div className="st-offerTrust">
          {TRUST_ITEMS.map((item) => (
            <span key={item.label} className="st-offerTrustItem">
              {item.icon} {item.label}
            </span>
          ))}
        </div>

        {/* FAQ */}
        <section className="st-faq">
          {FAQ.map((item) => (
            <details key={item.q} className="st-faqItem">
              <summary className="st-faqQ">{item.q}</summary>
              <p className="st-faqA">{item.a}</p>
            </details>
          ))}
        </section>

        <p className="st-footnote">
          Access unlocks as soon as your payment is confirmed, and stays active until the end of the period you paid for. Razorpay processes the payment; card details never reach our servers.
        </p>

        {/* Creator application for non-creators */}
        {!props.isCreator && !applicationSubmitted && (
          <CreatorApplication
            subscriptionPlan={plan}
            subscriptionStatus={status}
            onSubmitted={handleApplicationSubmitted}
            plans={props.plans}
          />
        )}
      </div>
    </div>
  );
}
