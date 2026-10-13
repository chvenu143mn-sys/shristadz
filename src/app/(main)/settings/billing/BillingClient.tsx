"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/lib/ui/Toast";
import { useBack } from "@/hooks/useBack";
import {
  AlertTriangle,
  CalendarX,
  Check,
  ChevronDown,
  ChevronLeft,
  Minus,
  ShieldCheck,
  Smartphone,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import type { Entitlements, PlanId, PlanStatus } from "@/lib/entitlements";
import { PlanRank } from "@/lib/entitlements/types";
import {
  STATUS_LABELS,
  TIER_FOR,
  annualPerMonth,
  planDisplayName,
  rupees,
  type PlanOffer,
} from "@/lib/plan-presentation";
import type { BillingCycle, PricingConfig } from "@/lib/pricing-types";
import { loadCheckoutJs, type RazorpayWindow } from "@/lib/razorpay-checkout";
import { CreatorApplication } from "@/features/settings/CreatorApplication";
import "@/features/settings/settings.css";
import "@/features/settings/billing.css";
import "@/features/auth/auth.css";

type BillingClientProps = {
  plan: PlanId;
  status: PlanStatus;
  renewsAt: string | null;
  entitlements: Entitlements;
  quota: { used: number; limit: number; remaining: number };
  dunning: { retryUrl: string | null; supportEmail: string } | null;
  plans: PlanOffer[];
  purchasable: Record<PlanId, { monthly: boolean; annual: boolean }>;
  introHints: Record<PlanId, { firstPaise: number; thenPaise: number } | null>;
  prefill: { name: string | null; email: string };
  config: PricingConfig;
  intent: "creator" | null;
  isCreator: boolean;
  creatorSetupComplete: boolean;
  pendingCheckout: { planId: string | null; since: string | null } | null;
};

const FAQ: { q: string; a: string }[] = [
  {
    q: "Can I cancel whenever I want?",
    a: "Yes. No lock-in, no cancellation fee. Turn off auto-renew and your plan runs to the end of the period you already paid for.",
  },
  {
    q: "How does the monthly payment work?",
    a: "You approve a UPI AutoPay mandate once, and Razorpay charges the same amount each cycle. Your plan never lapses because you forgot to renew.",
  },
  {
    q: "What happens when I use my monthly uploads?",
    a: "Uploads pause until your allowance resets next month. Nothing is deleted and your existing videos keep working. You can upgrade any time to raise the limit immediately.",
  },
  {
    q: "Do I need to pay to sell through my videos?",
    a: "No. Product tags and store links work on every plan, including Free. Paying raises how much you can publish and unlocks the analytics that show which videos drive clicks.",
  },
  {
    q: "Is my payment information safe?",
    a: "Razorpay processes the payment and holds your card and UPI details. Card numbers never reach Getnayi's servers and are never stored in our database.",
  },
];

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

function Mark({ on }: { on: boolean }) {
  return (
    <span className={`sub-cmpMark${on ? " sub-cmpMark--on" : ""}`}>
      {on ? (
        <Check size={15} strokeWidth={2.5} aria-label="Included" />
      ) : (
        <Minus size={15} strokeWidth={2.5} aria-label="Not included" />
      )}
    </span>
  );
}

/**
 * Single source of truth for the purchase flow state machine.
 * Replaces the previous overlapping booleans (justUpgraded, checkoutPlan)
 * that could all be true simultaneously and cause duplicate rendering.
 */
type PurchaseState =
  | { kind: "idle" }
  | { kind: "checkout_starting"; plan: PlanId }
  | { kind: "confirming" }
  | { kind: "success"; plan: PlanId; status: "confirmed" | "mandate" }
  | { kind: "payment_failed" };

export default function BillingClient({
  plan,
  status,
  renewsAt,
  entitlements,
  quota,
  dunning,
  plans,
  purchasable,
  introHints,
  prefill,
  config,
  intent,
  isCreator,
  creatorSetupComplete,
   pendingCheckout,
}: BillingClientProps) {
  const [applicationSubmitted, setApplicationSubmitted] = useState(false);
  const handleApplicationSubmitted = useCallback(() => setApplicationSubmitted(true), []);
  const goBack = useBack("/settings");
  const router = useRouter();
  const { toast } = useToast();
  const isEntitled = status === "ACTIVE" && plan !== "FREE";
  const isPaidLapsed = plan !== "FREE" && !isEntitled;
  const exhausted = quota.remaining === 0;
  const usedPct =
    quota.limit > 0 ? Math.min(100, Math.round((quota.used / quota.limit) * 100)) : 0;

  const target = plans.find((p) => p.id === config.targetPlan);
  const free = plans.find((p) => p.id === "FREE");
  const currentOffer = plans.find((p) => p.id === plan);

  const multiple =
    free && target && free.videoLimit > 0
      ? Math.round(target.videoLimit / free.videoLimit)
      : null;

  const [cmpOpen, setCmpOpen] = useState(false);
  const [cycle, setCycle] = useState<BillingCycle>(config.defaultCycle);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [checkoutErrorPlan, setCheckoutErrorPlan] = useState<PlanId | null>(null);
  const [cancelState, setCancelState] = useState<"idle" | "confirming" | "processing" | "done">("idle");
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [purchaseState, setPurchaseState] = useState<PurchaseState>({ kind: "idle" });
  const [planChangePlan, setPlanChangePlan] = useState<PlanId | null>(null);
  const [planChangeError, setPlanChangeError] = useState<string | null>(null);
  const [planChangeErrorPlan, setPlanChangeErrorPlan] = useState<PlanId | null>(null);
  const [pendingPlanChange, setPendingPlanChange] = useState<{
    toPlan: string;
    since: string;
  } | null>(null);

  /** A cycle is sellable only when the SERVER catalog resolves it. */
  function sellable(cardId: PlanId, c: BillingCycle): boolean {
    if (cardId === "FREE" || cardId === "ELITE") return false;
    return purchasable[cardId]?.[c === "annual" ? "annual" : "monthly"] ?? false;
  }

  const annualSellable = plans.some((p) => p.hasAnnual && sellable(p.id, "annual"));
  // If nothing can actually be bought yearly, never present the option.
  const effectiveCycle: BillingCycle = annualSellable && cycle === "annual" ? "annual" : "monthly";

  const sellableRanks = (Object.keys(purchasable) as PlanId[])
    .filter((id) => purchasable[id]?.monthly || purchasable[id]?.annual)
    .map((id) => PlanRank[id]);
  const highestSellableRank = sellableRanks.length ? Math.max(...sellableRanks) : -1;
  const isHighest =
    plan === "ELITE" || (highestSellableRank >= 0 && PlanRank[plan] >= highestSellableRank);
  const mainPlans = plans.filter((p) => {
    if (p.id === "ELITE") return false;
    if (isEntitled) return PlanRank[p.id] >= PlanRank[plan];
    return true;
  });
  const elitePlan = plans.find((p) => p.id === "ELITE") ?? null;
  const showEliteStrip = Boolean(elitePlan) && (!isEntitled || plan !== "ELITE");

  const targetName = target?.nameOverride ?? target?.name ?? planDisplayName(config.targetPlan);
  const hero = exhausted
    ? {
        eyebrow: "Out of uploads",
        title: "You've used all your uploads this month.",
        sub: `Free resets next month. ${targetName} gives you ${target?.videoLimit ?? 20} videos a month so a busy week never stops you publishing.`,
      }
    : status === "PAST_DUE"
      ? {
          eyebrow: "Payment incomplete",
          title: "Your paid features are paused.",
          sub: "Nothing was deleted. Fix the payment above and your analytics, priority review and upload allowance come straight back.",
        }
      : status === "CANCELLED" || status === "EXPIRED"
        ? {
            eyebrow: "Plan ended",
            title: "Your subscription has ended.",
            sub: "Nothing was deleted — your videos, links and profile are exactly as you left them. Subscribe again whenever you're ready.",
          }
        : status === "REFUNDED" || status === "CHARGEBACK"
          ? {
              eyebrow: "Subscription closed",
              title: "This subscription was closed.",
              sub: "Your content is untouched. Start a new subscription whenever you want to publish again.",
            }
          : isPaidLapsed
            ? {
                eyebrow: "Payment incomplete",
                title: "Your paid features are paused.",
                sub: "Nothing was deleted. Reactivate and your analytics, priority review and upload allowance come straight back.",
              }
            : { eyebrow: config.eyebrow, title: config.headline, sub: config.subhead };

  const canBuyTarget = PlanRank[config.targetPlan] > PlanRank[plan];

  function handleCheckout(targetPlan: PlanId) {
    setPurchaseState({ kind: "checkout_starting", plan: targetPlan });
    setCheckoutError(null);
    setCheckoutErrorPlan(null);
    void startCheckout(targetPlan);
  }

  async function startCheckout(targetPlan: PlanId) {
    try {
      const res = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId: targetPlan, cycle: effectiveCycle }),
      });
      const body = await res.json();
      if (!res.ok) {
        setCheckoutError(body?.error?.message ?? "Could not start checkout");
        setCheckoutErrorPlan(targetPlan);
        setPurchaseState({ kind: "idle" });
        return;
      }

      const subscriptionId = body.subscriptionId as string | undefined;
      const keyId = body.keyId as string | undefined;
      const checkoutUrl = body.checkoutUrl as string;
      const openHostedFallback = () => {
        // Hosted page remains the fallback (script blocked, no subscription
        // id, ctor missing). "Starting…" stays lit until the redirect starts.
        window.location.href = checkoutUrl;
      };

      if (!subscriptionId || !keyId) return openHostedFallback();
      try {
        await loadCheckoutJs();
      } catch {
        return openHostedFallback();
      }
      const RazorpayCtor = (window as RazorpayWindow).Razorpay;
      if (!RazorpayCtor) return openHostedFallback();

      const card = plans.find((p) => p.id === targetPlan);
      const rzp = new RazorpayCtor({
        key: keyId,
        subscription_id: subscriptionId,
        name: "Getnayi",
        description: `${card?.name ?? targetPlan} — ${card?.price ?? ""} ${card?.cadence ?? ""}`.trim(),
        theme: { color: "#C93E17" },
        prefill: { name: prefill.name ?? "", email: prefill.email },
        handler: async (response: Record<string, string | undefined>) => {
          const { razorpay_payment_id, razorpay_subscription_id, razorpay_signature } = response;
          if (!razorpay_payment_id || !razorpay_subscription_id || !razorpay_signature) {
            return openHostedFallback();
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
                plan: targetPlan,
                status: vj.subscriptionStatus === "authenticated" ? "mandate" : "confirmed",
              });
              toast(
                vj.subscriptionStatus === "authenticated"
                  ? "Payment received. Your plan activates once the UPI mandate is approved."
                  : "Payment received — your plan is activating"
              );
              // Refresh after a short delay so the user sees the success state
              // before the server-authoritative state replaces it.
              setTimeout(() => router.refresh(), 1500);
            } else {
              // The webhook is still the primary path — never claim failure
              // of money, only of this confirmation attempt.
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
      });
      rzp.open();
      setPurchaseState({ kind: "idle" });
    } catch {
      setPurchaseState({ kind: "idle" });
      setCheckoutError("Network error. Please try again.");
      setCheckoutErrorPlan(targetPlan);
    }
  }

  async function handleCancel() {
    setCancelState("processing");
    setCancelError(null);
    try {
      const res = await fetch("/api/billing/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cancelAtPeriodEnd: true }),
      });
      const body = await res.json();
      if (!res.ok) {
        setCancelError(body?.error?.message ?? "Could not cancel subscription");
        setCancelState("confirming");
        return;
      }
      setCancelState("done");
      toast("Subscription will be cancelled at the end of the billing period.");
    } catch {
      setCancelError("Network error. Please try again.");
      setCancelState("confirming");
    }
  }

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch("/api/billing/status", { cache: "no-store" });
        if (!res.ok) return;
        const body = await res.json();
        if (!cancelled && body?.pendingPlanChange) {
          setPendingPlanChange(body.pendingPlanChange);
        }
      } catch {
        setPendingPlanChange(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function handlePlanChange(targetPlan: PlanId) {
    setPlanChangePlan(targetPlan);
    setPlanChangeError(null);
    setPlanChangeErrorPlan(null);
    try {
      const res = await fetch("/api/billing/plan-change", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ toPlanId: targetPlan }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.ok && body?.ok) {
        setPlanChangePlan(null);
        setPendingPlanChange({ toPlan: targetPlan, since: new Date().toISOString() });
        toast(
          `Plan change to ${
            plans.find((p) => p.id === targetPlan)?.nameOverride ??
            plans.find((p) => p.id === targetPlan)?.name ??
            targetPlan
          } scheduled.`
        );
        router.refresh();
        return;
      }

      const code = typeof body?.error?.code === "string" ? body.error.code : null;
      if (code === "NO_ACTIVE_SUBSCRIPTION" || code === "NO_SUBSCRIPTION_REF") {
        setPlanChangePlan(null);
        await handleCheckout(targetPlan);
        return;
      }

      setPlanChangeError(body?.error?.message ?? "Could not change plan");
      setPlanChangeErrorPlan(targetPlan);
      setPlanChangePlan(null);
    } catch {
      setPlanChangeError("Network error. Please try again.");
      setPlanChangeErrorPlan(targetPlan);
      setPlanChangePlan(null);
    }
  }


  const isProcessing = Boolean(pendingCheckout);
  const purchaseInFlight = purchaseState.kind !== "idle";

  // Computed outside JSX narrowing scope so TypeScript can narrow properly
  const isCheckingOutCard = (cardId: PlanId): boolean =>
    purchaseState.kind === "checkout_starting" && purchaseState.plan === cardId;

  return (
    <div className="st-root">
      <header className="st-topbar">
        <div className="st-topbar-left">
          <button
            type="button"
            onClick={goBack}
            aria-label="Back to settings"
            className="st-backbtn"
          >
            <ChevronLeft size={22} strokeWidth={2} />
          </button>
          <h1 className="st-topbar-title">
            {isCreator || intent === "creator" ? "Creator & billing" : "Plan & billing"}
          </h1>
        </div>
      </header>

      <div className="st-shell st-price">
        {/* Dunning: a paused payment needs a way out, not just a label. */}
        {status === "PAST_DUE" && (
          <section className="sub-alert sub-alert--bad" role="alert">
            <span className="sub-alertIcon">
              <AlertTriangle size={17} strokeWidth={2.2} aria-hidden />
            </span>
            <div className="sub-alertBody">
              <h2 className="sub-alertTitle">Your last payment didn&apos;t go through</h2>
              <p className="sub-alertText">
                Paid features are paused until it does. Your videos, analytics and uploads are all
                still there — nothing was deleted.
              </p>
              <div className="sub-alertActions">
                {dunning?.retryUrl ? (
                  <a href={dunning.retryUrl} rel="noopener" className="sub-btn sub-btn--primary">
                    Retry payment
                  </a>
                ) : (
                  <a
                    href={`mailto:${dunning?.supportEmail ?? "support@getnayi.com"}?subject=Payment%20issue`}
                    className="sub-btn sub-btn--primary"
                  >
                    Contact support
                  </a>
                )}
                <a
                  href={`mailto:${dunning?.supportEmail ?? "support@getnayi.com"}?subject=Payment%20issue`}
                  className="sub-btn sub-btn--secondary"
                >
                  Get help
                </a>
              </div>
            </div>
          </section>
        )}

        {isProcessing && (
          <section className="sub-alert sub-alert--soft" role="status" aria-live="polite">
            <span className="sub-alertIcon">
              <Sparkles size={17} strokeWidth={2.2} aria-hidden />
            </span>
            <div className="sub-alertBody">
              <h2 className="sub-alertTitle">Payment in progress</h2>
              <p className="sub-alertText">
                Your subscription checkout is being set up. The page will update automatically once
                payment is confirmed.
              </p>
            </div>
          </section>
        )}

        {/* Purchase states — when active, the plan grid is HIDDEN to prevent
          duplicate plan details rendering alongside success messages. */}
        {purchaseState.kind === "success" && (
          <section className="sub-paid sub-in" role="status" aria-labelledby="purchase-success-title">
            <span className="sub-paidIcon">
              <Check size={17} strokeWidth={2.5} aria-hidden />
            </span>
            <div className="sub-paidBody">
              <h2 id="purchase-success-title" className="sub-paidTitle">
                Your plan is active
              </h2>
              <p className="sub-paidText">
                {purchaseState.status === "mandate"
                  ? "Approve the UPI mandate in your banking app and your plan activates automatically."
                  : "Your subscription is active — the plan card below now reflects your live plan."}
              </p>
            </div>
            <button
              type="button"
              className="sub-paidDismiss"
              onClick={() => {
                setPurchaseState({ kind: "idle" });
                router.refresh();
              }}
            >
              Go to billing
            </button>
          </section>
        )}

        {purchaseState.kind === "confirming" && (
          <section className="sub-paid sub-in" role="status" aria-live="polite">
            <span className="sub-paidIcon">
              <Sparkles size={17} strokeWidth={2.2} aria-hidden />
            </span>
            <div className="sub-paidBody">
              <h2 className="sub-paidTitle">Payment received — confirming your plan</h2>
              <p className="sub-paidText">
                Confirmation can take a little time. If your plan doesn&apos;t activate shortly,
                the webhook will complete it automatically.
              </p>
            </div>
          </section>
        )}

        {purchaseState.kind === "payment_failed" && (
          <section className="sub-alert sub-alert--soft" role="status" aria-live="polite">
            <span className="sub-alertIcon">
              <AlertTriangle size={17} strokeWidth={2.2} aria-hidden />
            </span>
            <div className="sub-alertBody">
              <h2 className="sub-alertTitle">Payment received — confirmation delayed</h2>
              <p className="sub-alertText">
                Your payment was received but confirmation is delayed. Your plan activates
                automatically once the webhook lands. No need to retry — retrying could create
                a duplicate subscription.
              </p>
            </div>
          </section>
        )}

        {purchaseState.kind === "checkout_starting" && (
          <section className="sub-alert sub-alert--soft" role="status" aria-live="polite">
            <span className="sub-alertIcon">
              <Sparkles size={17} strokeWidth={2.2} aria-hidden />
            </span>
            <div className="sub-alertBody">
              <h2 className="sub-paidTitle">Starting checkout…</h2>
              <p className="sub-paidText">
                Opening the payment page for {planDisplayName(purchaseState.plan)} —{" "}
                {effectiveCycle === "annual" ? "yearly" : "monthly"}.
              </p>
            </div>
          </section>
        )}

        {pendingPlanChange && (
          <section className="sub-alert sub-alert--soft" role="status" aria-live="polite">
            <span className="sub-alertIcon">
              <Sparkles size={17} strokeWidth={2.2} aria-hidden />
            </span>
            <div className="sub-alertBody">
              <h2 className="sub-alertTitle">Plan change scheduled</h2>
              <p className="sub-alertText">
                Switching to{" "}
                {plans.find((p) => p.id === pendingPlanChange.toPlan)?.nameOverride ??
                  plans.find((p) => p.id === pendingPlanChange.toPlan)?.name ??
                  pendingPlanChange.toPlan}
                {renewsAt ? ` — effective ${formatDate(renewsAt)}.` : "."} Your current plan stays
                active until then.
              </p>
            </div>
          </section>
        )}

        {/* Plan content (current summary + catalogue) — hidden while a purchase
          state is active to prevent duplicate plan rendering. */}
        {!purchaseInFlight && (
        <>
        {isEntitled ? (
          <section className="sub-hero sub-in" aria-labelledby="current-plan">
            <div className="sub-heroTop">
              <div>
                <h2 id="current-plan" className="sub-heroName">
                  {plans.find((p) => p.id === plan)?.nameOverride ?? planDisplayName(plan)}
                </h2>
                <p className="sub-heroMeta">
                  {currentOffer && (
                    <span className="sub-heroPrice">
                      {currentOffer.price} {currentOffer.cadence}
                    </span>
                  )}
                  <span>
                    {renewsAt
                      ? `Renews ${formatDate(renewsAt)}`
                      : "Active, with no upcoming renewal date on file."}
                  </span>
                </p>
              </div>
              <span
                className={`sub-status${status === "ACTIVE" ? "" : " sub-status--bad"}`}
              >
                <span className="sub-statusDot" aria-hidden />
                {STATUS_LABELS[status]}
              </span>
            </div>

            <div className="sub-meter">
              <div className="sub-meterTop">
                <span>Videos this month · {entitlements.maxResolution}</span>
                <span className="sub-meterValue">
                  {quota.used} / {quota.limit}
                </span>
              </div>
              <div
                className="sub-meterTrack"
                role="progressbar"
                aria-valuenow={quota.used}
                aria-valuemin={0}
                aria-valuemax={quota.limit}
                aria-label="Monthly upload allowance used"
              >
                <div
                  className={`sub-meterFill${exhausted ? " sub-meterFill--full" : ""}`}
                  style={{ width: `${usedPct}%` }}
                />
              </div>
              <p className="sub-meterHint">
                {exhausted
                  ? "You have used your full allowance. It resets at the start of next month."
                  : `${quota.remaining} ${quota.remaining === 1 ? "upload" : "uploads"} left this month.`}
              </p>
            </div>

            {isEntitled && (cancelState === "idle" || cancelState === "confirming") && (
              <div className="sub-heroActions">
                <button
                  type="button"
                  onClick={() => setCancelState("confirming")}
                  className="sub-btn sub-btn--secondary sub-btn--full"
                >
                  Cancel subscription
                </button>
              </div>
            )}

            {(cancelState === "confirming" || cancelState === "processing") && (
              <div className="sub-confirm">
                <p className="sub-confirmText">
                  Your subscription will remain active until the end of the billing period.
                  You will not be charged again.
                </p>
                <div className="sub-confirmActions">
                  <button
                    type="button"
                    onClick={handleCancel}
                    disabled={cancelState === "processing"}
                    className="sub-btn sub-btn--destructive"
                  >
                    {cancelState === "processing" ? "Cancelling…" : "Confirm cancellation"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCancelState("idle")}
                    className="sub-btn sub-btn--secondary"
                  >
                    Keep subscription
                  </button>
                </div>
                {cancelError && (
                  <p className="sub-formError" role="alert">
                    {cancelError}
                  </p>
                )}
              </div>
            )}

            {cancelState === "done" && (
              <div className="sub-done">
                <Check size={16} strokeWidth={2.5} aria-hidden />
                <span>Subscription will be cancelled at the end of the billing period.</span>
              </div>
            )}
          </section>
        ) : (
          <section className="sub-mkt">
            <p className="sub-kicker">{hero.eyebrow}</p>
            <h2 className="sub-h1">{hero.title}</h2>
            <p className="sub-h1sub">{hero.sub}</p>
          </section>
        )}

        {!isEntitled && annualSellable && (
          <div className="sub-segRow">
            <div className="sub-seg" role="tablist" aria-label="Billing period">
              {(["monthly", "annual"] as BillingCycle[]).map((c) => (
                <button
                  key={c}
                  type="button"
                  role="tab"
                  aria-selected={effectiveCycle === c}
                  className="sub-segBtn"
                  onClick={() => setCycle(c)}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
                      e.preventDefault();
                      setCycle(c === "monthly" ? "annual" : "monthly");
                    }
                  }}
                >
                  {c === "monthly" ? "Monthly" : "Yearly"}
                  {c === "annual" && target?.annualSavePercent ? (
                    <span className="sub-segSave">−{target.annualSavePercent}%</span>
                  ) : null}
                </button>
              ))}
            </div>
            {effectiveCycle === "annual" && config.annualNote && (
              <p className="sub-segNote">{config.annualNote}</p>
            )}
          </div>
        )}

        {isEntitled && isHighest && (
          <p className="sub-highestNote" role="status">
            You&apos;re on our highest plan — every paid feature is already unlocked.
          </p>
        )}

        <div className="sub-grid">
          {mainPlans.map((card) => {
            const isCurrent = card.id === plan;
            const isTarget = card.id === config.targetPlan;
            const annualAvailable = sellable(card.id, "annual");
            const useAnnual = effectiveCycle === "annual" && annualAvailable && card.hasAnnual;
            const canAct =
              !isHighest &&
              card.id !== "FREE" &&
              card.id !== "ELITE" &&
              PlanRank[card.id] > PlanRank[plan] &&
              sellable(card.id, effectiveCycle);
            const features = [...card.features, ...(card.extraFeatures ?? [])];
            const isCheckingOut = isCheckingOutCard(card.id);

            const showAnnual = useAnnual && card.annualPricePaise !== null;
            const amount = showAnnual ? rupees(card.annualPricePaise as number) : card.price;
            const was = showAnnual
              ? card.annualWasPricePaise
                ? rupees(card.annualWasPricePaise)
                : null
              : card.wasPrice;
            const per = showAnnual ? "per year" : card.cadence;
            const perMonthHint =
              showAnnual && card.annualPricePaise !== null
                ? `≈ ${rupees(annualPerMonth(card.annualPricePaise))}/month`
                : null;
            // Never render a "Save null%" — a yearly price that is not actually
            // cheaper than 12 monthly payments simply shows no saving claim.
            const saveLabel =
              showAnnual && card.annualSavePercent !== null
                ? `Save ${card.annualSavePercent}% vs paying monthly`
                : !showAnnual && card.savePercent !== null
                  ? `Save ${card.savePercent}% at the launch price`
                  : null;

            return (
              <article
                key={card.id}
                className={`sub-plan${isCurrent ? " sub-plan--current" : ""}${
                  isTarget && !isCurrent ? " sub-plan--target" : ""
                }${canAct ? " sub-plan--interactive" : ""}`}
              >
                {isTarget && !isCurrent && card.badge && (
                  <span className="sub-planBadge">{card.badge}</span>
                )}

                <div className="sub-planHead">
                  <h3 className="sub-planName">{card.nameOverride ?? card.name}</h3>
                  {isCurrent && <span className="sub-planTag">Current plan</span>}
                </div>
                <p className="sub-planFor">{card.summary ?? TIER_FOR[card.id]}</p>

                <div className="sub-amount">
                  {was && <span className="sub-amountWas">{was}</span>}
                  <span className="sub-amountNum">{amount}</span>
                  <span className="sub-amountPer">{per}</span>
                </div>
                {perMonthHint && <p className="sub-perMonth">{perMonthHint}</p>}
                {!showAnnual && !isCurrent && introHints[card.id] && (
                  <p className="sub-introHint">
                    First month {rupees(introHints[card.id]!.firstPaise)} via UPI AutoPay, then{" "}
                    {rupees(introHints[card.id]!.thenPaise)}/month
                  </p>
                )}

                {isTarget && !isCurrent && saveLabel && (
                  <span className="sub-saveLine">
                    <TrendingUp size={13} strokeWidth={2.4} aria-hidden />
                    {saveLabel}
                  </span>
                )}

                <ul className="sub-feats">
                  {features.map((f) => (
                    <li key={f}>
                      <Check size={15} strokeWidth={2.5} aria-hidden />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>

                {canAct ? (
                  <div className="sub-planCta">
                    <button
                      type="button"
                      onClick={() =>
                        isEntitled ? void handlePlanChange(card.id) : void handleCheckout(card.id)
                      }
                      disabled={purchaseState.kind !== "idle" || planChangePlan === card.id}
                      className={`sub-btn ${
                        isTarget && status !== "PAST_DUE"
                          ? "sub-btn--primary"
                          : "sub-btn--secondary"
                      }`}
                    >
                      {isCheckingOut
                        ? "Starting…"
                        : planChangePlan === card.id
                          ? "Updating…"
                          : isEntitled
                            ? `Switch to ${card.nameOverride ?? card.name}`
                            : isTarget
                              ? config.ctaLabel
                              : `Start ${card.nameOverride ?? card.name}`}
                    </button>
                    {isTarget && <p className="sub-planHint">{config.ctaReassurance}</p>}
                    {checkoutError && checkoutErrorPlan === card.id && (
                      <p className="sub-planHint sub-planHint--error" role="alert">
                        {checkoutError}
                      </p>
                    )}
                    {planChangeError && planChangeErrorPlan === card.id && (
                      <p className="sub-planHint sub-planHint--error" role="alert">
                        {planChangeError}
                      </p>
                    )}
                  </div>
                ) : (
                  !isCurrent && (
                    <p className="sub-planNote">
                      {card.id !== "FREE"
                        ? "Included in your current plan."
                        : "Included on every account."}
                    </p>
                  )
                )}
              </article>
            );
          })}
        </div>

        {showEliteStrip && elitePlan && (
          <section className="sub-elite" aria-label="Elite plan">
            <div className="sub-eliteBody">
              <h3 className="sub-eliteName">{elitePlan.nameOverride ?? elitePlan.name}</h3>
              <p className="sub-eliteSub">
                {elitePlan.summary ?? TIER_FOR.ELITE} By invitation — keep earning to qualify.
              </p>
            </div>
            <a
              href="mailto:support@getnayi.com?subject=Elite%20invite%20request"
              className="sub-btn sub-btn--secondary"
            >
              Request an invite
            </a>
          </section>
        )}

        <div className="sub-trust">
          <span className="sub-trustItem">
            <ShieldCheck size={14} strokeWidth={2} aria-hidden />
            Payments secured by Razorpay
          </span>
          <span className="sub-trustItem">
            <Smartphone size={14} strokeWidth={2} aria-hidden />
            UPI AutoPay, cards, netbanking
          </span>
          <span className="sub-trustItem">
            <CalendarX size={14} strokeWidth={2} aria-hidden />
            Cancel anytime
          </span>
        </div>

        <section className="sub-cmp" data-open={cmpOpen}>
          <button
            type="button"
            className="sub-cmpHead"
            aria-expanded={cmpOpen}
            onClick={() => setCmpOpen((v) => !v)}
          >
            Compare plans in detail
            <ChevronDown size={16} strokeWidth={2} className="sub-cmpChev" aria-hidden />
          </button>
          <div className="sub-cmpScroll" data-open={cmpOpen}>
            <table className="sub-cmpTable">
            <thead>
              <tr>
                <th scope="col">
                  Feature
                </th>
                {plans.map((c) => (
                  <th key={c.id} scope="col" className={c.id === plan ? "sub-cmpCurrent" : ""}>
                    {c.nameOverride ?? c.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Videos per month</th>
                {plans.map((c) => (
                  <td key={c.id} className={c.id === plan ? "sub-cmpCurrent" : ""}>
                    {c.videoLimit.toLocaleString("en-IN")}
                  </td>
                ))}
              </tr>
              <tr>
                <th scope="row">Max upload quality</th>
                {plans.map((c) => (
                  <td key={c.id} className={c.id === plan ? "sub-cmpCurrent" : ""}>
                    {c.maxResolution}
                  </td>
                ))}
              </tr>
              <tr>
                <th scope="row">Priority review</th>
                {plans.map((c) => (
                  <td key={c.id} className={c.id === plan ? "sub-cmpCurrent" : ""}>
                    <Mark on={c.priorityModeration} />
                  </td>
                ))}
              </tr>
              <tr>
                <th scope="row">Creator analytics</th>
                {plans.map((c) => (
                  <td key={c.id} className={c.id === plan ? "sub-cmpCurrent" : ""}>
                    <Mark on={c.analytics} />
                  </td>
                ))}
              </tr>
              <tr>
                <th scope="row">Verified badge</th>
                {plans.map((c) => (
                  <td key={c.id} className={c.id === plan ? "sub-cmpCurrent" : ""}>
                    <Mark on={c.verifiedBadge} />
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
          </div>
        </section>

        <section className="sub-faqSection">
          <div className="sub-faq">
            {FAQ.map((item) => (
              <details key={item.q} className="sub-faqItem">
                <summary className="sub-faqQ">{item.q}</summary>
                <p className="sub-faqA">{item.a}</p>
              </details>
            ))}
          </div>
        </section>

        <p className="sub-foot">
          Access unlocks as soon as your payment is confirmed, and stays active until the end of the
          period you paid for. Razorpay processes the payment; card details never reach our servers.
        </p>

        {!isCreator && !applicationSubmitted && (
          <CreatorApplication
            subscriptionPlan={plan}
            subscriptionStatus={status}
            onSubmitted={handleApplicationSubmitted}
            plans={plans}
          />
        )}

        </>
        )}
      </div>

      {canBuyTarget && target && (() => {
        const targetCheckingOut = isCheckingOutCard(config.targetPlan);
        return (
        <div className="sub-sticky">
          <div className="sub-stickyBody">
            <p className="sub-stickyPrice">
              {effectiveCycle === "annual" && target.annualPricePaise !== null
                ? rupees(target.annualPricePaise)
                : target.price}
              <span className="sub-stickyPer">
                {effectiveCycle === "annual" ? "per year" : target.cadence}
              </span>
            </p>
            <p className="sub-stickyMeta">{config.ctaReassurance}</p>
            {checkoutError && checkoutErrorPlan === config.targetPlan && (
              <p className="sub-stickyNote" role="alert">
                {checkoutError}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => handleCheckout(config.targetPlan)}
            disabled={targetCheckingOut}
            className="sub-btn sub-btn--primary"
          >
            {targetCheckingOut ? "Starting…" : config.ctaLabel}
          </button>
        </div>
        );
      })()}
    </div>
  );
}