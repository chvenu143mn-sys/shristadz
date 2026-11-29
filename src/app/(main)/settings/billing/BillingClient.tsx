"use client";

import { useState, useCallback, useEffect } from "react";
import { ChevronLeft, Clock, CreditCard, Shield, Smartphone, CalendarX } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useToast } from "@/lib/ui/Toast";
import { apiErrorMessage } from "@/lib/api-error";
import { useBack } from "@/hooks/useBack";
import type { Entitlements, PlanId, Subscription } from "@/lib/entitlements/types";
import { PLAN_ORDER, PlanRank, isPlanId } from "@/lib/entitlements/types";
import { STATUS_LABELS, planDisplayName, type PlanOffer } from "@/lib/plan-presentation";
import type { BillingCycle } from "@/lib/pricing-types";
import { colors } from "@/design-system";
import { RazorpayWindow, loadCheckoutJs } from "@/lib/razorpay-checkout";
import { PurchaseStateBanner } from "./PurchaseStateBanner";
import { useContent } from "@/lib/use-content";
import { ApplicationChecklist } from "./ApplicationChecklist";
import { ReadOnlyPlans } from "./ReadOnlyPlans";
import type { BrandPathRow, CreatorPathRow } from "@/lib/account-paths";
import { CurrentPlanHero } from "./CurrentPlanHero";
import { PlanGrid } from "./PlanGrid";
import { ComparisonTable } from "./ComparisonTable";
import { EliteStrip } from "./EliteStrip";
import { CreatorApplication } from "@/features/settings/CreatorApplication";
import { MinorConfirmation } from "@/components/MinorConfirmation";
import "@/features/settings/settings.css";
import "@/features/auth/auth.css";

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
  /** Server-computed under-18 flag; renders the guardian confirmation checkbox. */
  isMinor?: boolean;
  /** Brand surfaces globally disabled — hide the brand application CTA. */
  brandHidden?: boolean;
  /**
   * Whether this account is an approved creator or brand. Server-computed by
   * `canSeeBilling`, the same predicate the settings nav uses to decide whether
   * to link here at all. When false the page becomes a funnel: checklist, then
   * application, then read-only plan detail  -  and no checkout anywhere.
   */
  approved: boolean;
  /** The applicant's real, per-path application state for the checklist. */
  application: { creator: CreatorPathRow; brand: BrandPathRow };
  pendingCheckout: { planId: string | null; since: string | null } | null;
  /**
   * Recovery affordance for a failed renewal. Null for everyone else. The page
   * used to compute this and drop it on the floor, so a PAST_DUE subscriber was
   * told to "Reactivate" with nothing to reactivate with.
   */
  dunning: { retryUrl: string | null; supportEmail: string } | null;
}

export type { PurchaseState };
type PurchaseState =
  | { kind: "idle" }
  | { kind: "checkout_starting"; plan: PlanId }
  | { kind: "confirming" }
  | { kind: "success"; plan: PlanId; status: "confirmed" | "mandate" }
  | { kind: "payment_failed" };

const FALLBACK_FAQ: { q: string; a: string }[] = [
  { q: "Can I cancel whenever I want?", a: "Yes. No lock-in, no cancellation fee. Turn off auto-renew and your plan runs to the end of the period you already paid for." },
  { q: "How does the monthly payment work?", a: "You approve a UPI AutoPay mandate once, and Razorpay charges the same amount each cycle. Your plan never lapses because you forgot to renew." },
  { q: "What happens when I use my monthly uploads?", a: "Uploads pause until your allowance resets next month. Nothing is deleted. You can upgrade any time to raise the limit immediately." },
  { q: "Do I need to pay to sell through your videos?", a: "No. Product tags and store links work on every plan, including Free. Paying raises how much you can publish and unlocks analytics." },
  { q: "Is my payment information safe?", a: "Razorpay processes the payment and holds your card and UPI details. Card numbers never reach Getnayi's servers." },
];

const TRUST_ITEMS: { icon: React.ReactNode; label: string; key: string }[] = [
  { icon: <Shield size={14} strokeWidth={2} />, label: "Payments secured by Razorpay", key: "razorpay" },
  { icon: <Smartphone size={14} strokeWidth={2} />, label: "UPI AutoPay, cards, netbanking", key: "upi" },
  { icon: <CalendarX size={14} strokeWidth={2} />, label: "Cancel anytime", key: "cancel" },
];

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

type CommercialReq = {
  documentId: string;
  slug: string;
  title: string;
  latestVersionId: string;
  latestVersion: string;
  status: string;
};

export default function BillingClient(props: BillingClientProps) {
  const router = useRouter();
  const { toast } = useToast();
  const goBack = useBack("/settings");
  const { entries: t } = useContent({
    "billing.back_settings": "Back to settings",
    "billing.title_creator": "Creator & billing",
    "billing.title_plan": "Plan & billing",
    "billing.pending_title": "Checkout already in progress",
    "billing.pending_text": "You already have a checkout open {plan}. Finish it in the payment window, or start again once it expires - an abandoned checkout clears itself after 30 minutes.",
    "billing.planchange_title": "Plan change scheduled",
    "billing.planchange_text": "Switching to {plan}{effective} Your current plan stays active until then.",
    "billing.planchange_effective": " - effective {date}.",
    "billing.planchange_effective_none": ".",
    "billing.exhausted_eyebrow": "Out of uploads",
    "billing.exhausted_title": "You've used all your uploads this month",
    "billing.exhausted_sub": "Free resets next month. {plan} gives you {limit} videos a month.",
    "billing.lapsed_eyebrow": "Payment incomplete",
    "billing.lapsed_title": "Your paid features are paused",
    "billing.lapsed_sub": "Nothing was deleted. Reactivate and your analytics, priority review and upload allowance come straight back.",
    "billing.dunning_title": "We couldn't take your payment",
    "billing.dunning_text_prefix": "Your plan is paused, not cancelled. Retry the payment or update your mandate and your analytics, priority review and upload allowance come straight back - nothing was deleted. Stuck? Email ",
    "billing.dunning_text_suffix": ".",
    "billing.commercial_head": "Before you pay",
    "billing.commercial_sub": "Subscription purchases require accepting these commercial terms. Review each policy and tick the checkbox to proceed to payment.",
    "billing.commercial_accept_label": "I agree to the policies above (required to complete payment)",
    "billing.commercial_accept": "Accept policies & continue",
    "billing.commercial_accepting": "Accepting…",
    "billing.commercial_accept_failed": "Could not record your acceptance. Try again.",
    "billing.commercial_required": "Accept the required policies above before continuing to payment.",
    "billing.dunning_retry": "Retry payment",
    "billing.dunning_email": "Email support",
    "billing.monthly": "Monthly",
    "billing.yearly": "Yearly",
    "billing.trust_razorpay": "Payments secured by Razorpay",
    "billing.trust_upi": "UPI AutoPay, cards, netbanking",
    "billing.trust_cancel": "Cancel anytime",
    "billing.footnote": "Access unlocks as soon as your payment is confirmed, and stays active until the end of the period you paid for. Razorpay processes the payment; card details never reach our servers.",
    "billing.faq.1.q": "Can I cancel whenever I want?",
    "billing.faq.1.a": "Yes. No lock-in, no cancellation fee. Turn off auto-renew and your plan runs to the end of the period you already paid for.",
    "billing.faq.2.q": "How does the monthly payment work?",
    "billing.faq.2.a": "You approve a UPI AutoPay mandate once, and Razorpay charges the same amount each cycle. Your plan never lapses because you forgot to renew.",
    "billing.faq.3.q": "What happens when I use my monthly uploads?",
    "billing.faq.3.a": "Uploads pause until your allowance resets next month. Nothing is deleted. You can upgrade any time to raise the limit immediately.",
    "billing.faq.4.q": "Do I need to pay to sell through your videos?",
    "billing.faq.4.a": "No. Product tags and store links work on every plan, including Free. Paying raises how much you can publish and unlocks analytics.",
    "billing.faq.5.q": "Is my payment information safe?",
    "billing.faq.5.a": "Razorpay processes the payment and holds your card and UPI details. Card numbers never reach Getnayi's servers.",
  });

  // Stable identity: CreatorApplication lists onSubmitted in a useEffect dep
  // array, so an inline arrow would refetch on every cycle/purchaseState change.
  const refresh = useCallback(() => router.refresh(), [router]);

  const { plan, status, renewsAt } = props.subscription;
  const isEntitled = status === "ACTIVE" && plan !== "FREE";
  const isPaidLapsed = plan !== "FREE" && !isEntitled;
  const exhausted = props.quota.remaining === 0;

  const [cycle, setCycle] = useState<BillingCycle>(props.config.defaultCycle);
  const [selectedPlan, setSelectedPlan] = useState<PlanId>(props.config.targetPlan);
  const [purchaseState, setPurchaseState] = useState<PurchaseState>({ kind: "idle" });
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [guardianConsent, setGuardianConsent] = useState(false);
  const [consentPendingCard, setConsentPendingCard] = useState<PlanId | null>(null);
  const [planChangePlan, setPlanChangePlan] = useState<PlanId | null>(null);
  const [pendingPlanChange, setPendingPlanChange] = useState<{
    toPlan: string;
    since: string;
  } | null>(null);
  const [commercialReqs, setCommercialReqs] = useState<CommercialReq[]>([]);
  const [commercialAccepted, setCommercialAccepted] = useState(false);
  const [acceptingCommercial, setAcceptingCommercial] = useState(false);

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

  const title = props.isCreator || props.intent === "creator" ? t["billing.title_creator"] : t["billing.title_plan"];

  // A failed renewal must always leave a way forward. Prefer the hosted
  // mandate-update page; fall back to email when it is not configured, so the
  // customer is never told to reactivate with no way to do it.
  const dunning = props.dunning;
  const dunningHref = dunning
    ? dunning.retryUrl ?? `mailto:${dunning.supportEmail}`
    : null;

  const handleCheckout = (targetPlanId: PlanId) => {
    // Required commercial policies (subscription/refund terms) must be
    // accepted before a paid checkout starts. They are rendered inline above
    // the plan grid; block the flow until ticked.
    if (commercialReqs.length > 0 && !commercialAccepted) {
      setCheckoutError(t["billing.commercial_required"]);
      return;
    }
    // Minors must confirm guardian consent before a paid checkout starts. The
    // prompt stays hidden until they actually try to buy, so the plan page
    // never shows a stray consent line; once ticked, checkout proceeds.
    if (props.isMinor && !guardianConsent) {
      setConsentPendingCard(targetPlanId);
      return;
    }
    setPurchaseState({ kind: "checkout_starting", plan: targetPlanId });
    setCheckoutError(null);
    void startCheckout(targetPlanId);
  };

  async function startCheckout(targetPlanId: PlanId) {
    try {
      const res = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId: targetPlanId, cycle: effectiveCycle, ...(guardianConsent ? { guardianConsent: true } : {}) }),
      });
      const body = await res.json();
      if (!res.ok) {
        setCheckoutError(apiErrorMessage(body?.error, "Could not start checkout"));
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
        description: `${card?.nameOverride ?? card?.name ?? targetPlanId}  -  ${card?.price ?? ""}`.trim(),
        theme: { color: colors.accentCta },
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
              toast(vj.subscriptionStatus === "authenticated" ? "Payment received. Your plan activates once the UPI mandate is approved." : "Payment received  -  your plan is activating");
              setTimeout(() => router.refresh(), 1500);
            } else if (vr.status === 403 && vj?.code === "CREATOR_APPROVAL_REQUIRED") {
              // The approval gate held at activation (BUG-002). Saying
              // "confirmation is delayed" here would be false: this plan will
              // not activate until the application is approved, so say that.
              setPurchaseState({ kind: "idle" });
              setCheckoutError(
                apiErrorMessage(vj?.error, "This plan activates once your application is approved.")
              );
              toast("This plan activates once your creator application is approved.");
              setTimeout(() => router.refresh(), 1500);
            } else {
              setPurchaseState({ kind: "payment_failed" });
              toast("Payment received  -  confirmation is delayed; your plan activates automatically.");
            }
          } catch {
            setPurchaseState({ kind: "payment_failed" });
            toast("Payment received  -  confirmation is delayed; your plan activates automatically.");
          }
        },
        modal: {
          ondismiss: () => {
            setPurchaseState({ kind: "idle" });
            toast("Checkout closed  -  you have not been charged.");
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

  const isCheckingOutCard = (cardId: PlanId): boolean =>
    purchaseState.kind === "checkout_starting" && purchaseState.plan === cardId;

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const res = await fetch("/api/billing/status", { cache: "no-store", signal: controller.signal });
        if (controller.signal.aborted) return;
        if (!res.ok) return;
        const body = await res.json();
        if (!controller.signal.aborted && body?.pendingPlanChange) {
          setPendingPlanChange(body.pendingPlanChange);
        }
      } catch {
        if (!controller.signal.aborted) setPendingPlanChange(null);
      }
    })();
    return () => controller.abort();
  }, []);

  // Commercial-terms gate: subscription checkout enforces pending required
  // policies server-side (409). Surface them inline BEFORE the buy button so
  // the customer can accept them in place instead of hitting a wall after
  // clicking Buy.
  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const res = await fetch("/api/billing/requirements", { cache: "no-store", signal: controller.signal });
        if (controller.signal.aborted) return;
        if (!res.ok) return;
        const body = await res.json().catch(() => null);
        if (!controller.signal.aborted) {
          const reqs = Array.isArray(body?.requirements) ? body.requirements : [];
          setCommercialReqs(reqs as CommercialReq[]);
          if (reqs.length === 0) setCommercialAccepted(true);
        }
      } catch {
        // Requirements are a best-effort helper; checkout still enforces.
      }
    })();
    return () => controller.abort();
  }, []);

  async function acceptCommercial() {
    if (acceptingCommercial) return;
    setAcceptingCommercial(true);
    try {
      for (const doc of commercialReqs) {
        const res = await fetch("/api/legal/accept", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            documentId: doc.documentId,
            versionId: doc.latestVersionId,
            source: "CHECKOUT",
            acceptanceMethod: "CHECKBOX",
          }),
        });
        if (!res.ok) throw new Error("accept failed");
      }
      setCommercialAccepted(true);
      const res = await fetch("/api/billing/requirements", { cache: "no-store" });
      const body = await res.json().catch(() => null);
      if (Array.isArray(body?.requirements)) setCommercialReqs(body.requirements);
    } catch {
      toast(t["billing.commercial_accept_failed"], "error");
    } finally {
      setAcceptingCommercial(false);
    }
  }

  async function handlePlanChange(targetPlanId: PlanId) {
    setPlanChangePlan(targetPlanId);
    setCheckoutError(null);
    try {
      const res = await fetch("/api/billing/plan-change", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ toPlanId: targetPlanId }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.ok && body?.ok) {
        setPendingPlanChange({ toPlan: targetPlanId, since: new Date().toISOString() });
        toast(`Plan change to ${planDisplayName(targetPlanId)} scheduled.`);
        router.refresh();
        return;
      }
      const code = typeof body?.code === "string" ? body.code : null;
      if (code === "NO_ACTIVE_SUBSCRIPTION" || code === "NO_SUBSCRIPTION_REF") {
        handleCheckout(targetPlanId);
        return;
      }
      const message = apiErrorMessage(body?.error, "Could not change plan");
      setCheckoutError(message);
      toast(message);
    } catch {
      setCheckoutError("Network error. Please try again.");
      toast("Network error. Please try again.");
    } finally {
      setPlanChangePlan(null);
    }
  }

  const handlePlanCardAction = (targetPlanId: PlanId) => {
    if (isEntitled) void handlePlanChange(targetPlanId);
    else handleCheckout(targetPlanId);
  };

  return (
    <div className="st-root">
      <header className="st-topbar">
        <div className="st-topbar-left">
          <button type="button" onClick={goBack} aria-label={t["billing.back_settings"]} className="st-backbtn">
            <ChevronLeft size={22} strokeWidth={2} />
          </button>
          <h1 className="st-topbar-title">{title}</h1>
        </div>
      </header>

      <div className="st-shell st-price">
        <PurchaseStateBanner purchaseState={purchaseState} effectiveCycle={effectiveCycle} />

        {/* A live pending row makes /api/billing/checkout answer 409. Say so
            here, before the customer clicks Buy and meets an unexplained
            error. The checkout page itself expires in 30 minutes. */}
        {props.pendingCheckout && !purchaseInFlight && (
          <section className="st-processing" role="status" aria-live="polite">
            <div className="st-processingIcon">
              <Clock size={18} strokeWidth={2} aria-hidden />
            </div>
            <div className="st-processingBody">
              <h2 className="st-processingTitle">{t["billing.pending_title"]}</h2>
              <p className="st-processingText">
                {t["billing.pending_text"].replace(
                  "{plan}",
                  props.pendingCheckout.planId
                    ? ` for ${planDisplayName(props.pendingCheckout.planId as PlanId)}`
                    : ""
                )}
              </p>
            </div>
          </section>
        )}

        {/* A scheduled plan change (POST /api/billing/plan-change) is persisted
            server-side and reported by /api/billing/status. Say so until the
            webhook lands the new plan, so the CTA can't be mistaken for a no-op. */}
        {pendingPlanChange && isEntitled && !purchaseInFlight && (
          <section className="st-processing" role="status" aria-live="polite">
            <div className="st-processingIcon">
              <Clock size={18} strokeWidth={2} aria-hidden />
            </div>
            <div className="st-processingBody">
              <h2 className="st-processingTitle">{t["billing.planchange_title"]}</h2>
              <p className="st-processingText">
                {t["billing.planchange_text"]
                  .replace(
                    "{plan}",
                    isPlanId(pendingPlanChange.toPlan)
                      ? planDisplayName(pendingPlanChange.toPlan)
                      : pendingPlanChange.toPlan
                  )
                  .replace(
                    "{effective}",
                    renewsAt
                      ? t["billing.planchange_effective"].replace("{date}", formatDate(renewsAt))
                      : t["billing.planchange_effective_none"]
                  )}
              </p>
            </div>
          </section>
        )}

        {exhausted ? (
          <section className="st-priceHero">
            <span className="st-priceEyebrow">{t["billing.exhausted_eyebrow"]}</span>
            <h2 className="st-priceH1">{t["billing.exhausted_title"]}</h2>
            <p className="st-priceSub">
              {t["billing.exhausted_sub"]
                .replace("{plan}", planDisplayName(props.config.targetPlan))
                .replace("{limit}", String(props.entitlements.videoLimit))}
            </p>
          </section>
        ) : isPaidLapsed ? (
          <section className="st-priceHero">
            <span className="st-priceEyebrow">{t["billing.lapsed_eyebrow"]}</span>
            <h2 className="st-priceH1">{t["billing.lapsed_title"]}</h2>
            <p className="st-priceSub">{t["billing.lapsed_sub"]}</p>
          </section>
        ) : isEntitled ? (
          null
        ) : (
          <section className="st-priceHero">
            <span className="st-priceEyebrow">{props.config.eyebrow}</span>
            <h2 className="st-priceH1">{props.config.headline}</h2>
            <p className="st-priceSub">{props.config.subhead}</p>
            <div className="st-priceHeroRule" />
          </section>
        )}

        {/* Failed-renewal recovery. Rendered above the plan grid so the way back
            is the first thing a PAST_DUE customer sees, not a scroll away.
            Suppressed while a checkout is in flight  -  that customer has not
            failed a payment, and telling them so would be wrong. */}
        {dunning && dunningHref && !props.pendingCheckout && (
          <section className="st-dun" role="status">
            <div className="st-dunIcon">
              <CreditCard size={20} strokeWidth={2} aria-hidden />
            </div>
            <div className="st-dunBody">
              <h2 className="st-dunTitle">{t["billing.dunning_title"]}</h2>
              <p className="st-dunText">
                {t["billing.dunning_text_prefix"]}
                <a href={`mailto:${dunning.supportEmail}`}>{dunning.supportEmail}</a>
                {t["billing.dunning_text_suffix"]}
              </p>
              <div className="st-dunActions">
                <a
                  href={dunningHref}
                  className="st-btn st-btn--primary"
                  {...(dunning.retryUrl
                    ? { target: "_blank", rel: "noopener noreferrer" }
                    : {})}
                >
                  {dunning.retryUrl ? t["billing.dunning_retry"] : t["billing.dunning_email"]}
                </a>
              </div>
            </div>
          </section>
        )}

        {/* Current plan card for entitled users */}
        {isEntitled && !purchaseInFlight && (
          <CurrentPlanHero
            subscription={props.subscription}
            entitlements={props.entitlements}
            quota={props.quota}
            // Same offer the plan grid prices from, so the hero can never quote
            // a number checkout would not charge.
            planOffer={props.plans.find((p) => p.id === props.subscription.plan) ?? null}
          />
        )}

        {/* Unapproved visitor: check the application, then apply. Rendered
            before every plan surface so status is never mistaken for a plan
            they are already able to buy. */}
        {!purchaseInFlight && !props.approved && (
          <ApplicationChecklist
            creator={props.application.creator}
            brand={props.application.brand}
            intent={props.intent}
            brandHidden={props.brandHidden}
          />
        )}

        {/* Commercial-terms acceptance (subscription checkout). Shown only to
            approved buyers with pending required policies; ticking accepts
            each document via source=CHECKOUT and records the ledger rows. */}
        {!purchaseInFlight && props.approved && commercialReqs.length > 0 && (
          <section className="st-card" style={{ marginTop: 24 }}>
            <h2 className="st-section-head">{t["billing.commercial_head"]}</h2>
            <p className="st-help" style={{ padding: "0 0 12px" }}>
              {t["billing.commercial_sub"]}
            </p>
            <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 8 }}>
              {commercialReqs.map((doc) => (
                <li key={doc.documentId}>
                  <Link href={`/legal/${doc.slug}`} target="_blank" rel="noreferrer" className="st-linkBtn">
                    {doc.title} · v{doc.latestVersion.replace("v", "")} ↗
                  </Link>
                </li>
              ))}
            </ul>
            <label className="st-checkboxRow" style={{ marginTop: 16 }}>
              <input
                type="checkbox"
                checked={commercialAccepted}
                disabled={acceptingCommercial}
                onChange={(e) => setCommercialAccepted(e.target.checked)}
              />
              <span className="st-checkboxText">{t["billing.commercial_accept_label"]}</span>
            </label>
            {!commercialAccepted && (
              <button
                type="button"
                onClick={() => void acceptCommercial()}
                disabled={acceptingCommercial}
                className="st-btn st-btn--secondary"
                style={{ width: "100%", marginTop: 12 }}
              >
                {acceptingCommercial ? t["billing.commercial_accepting"] : t["billing.commercial_accept"]}
              </button>
            )}
          </section>
        )}

        {/* Cycle switcher for non-entitled users browsing upgrades. Approved
            only  -  there is no cycle to pick while checkout is still locked. */}
        {!purchaseInFlight && props.approved && !isEntitled && annualSellable && (
          <div className="st-cycleWrap">
            <div className="st-cycle">
              <div className="st-cyclePill" data-annual={cycle === "annual"} />
              <button
                type="button"
                className={`st-cycleBtn ${cycle === "monthly" ? "st-cycleBtn--on" : ""}`}
                onClick={() => setCycle("monthly")}
              >
                {t["billing.monthly"]}
              </button>
              <button
                type="button"
                className={`st-cycleBtn ${cycle === "annual" ? "st-cycleBtn--on" : ""}`}
                onClick={() => setCycle("annual")}
              >
                {t["billing.yearly"]}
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

        {/* Plan grid, Elite strip and comparison table are all plan surfaces.
            Hidden only while the creator block below will render  -  otherwise an
            approved creator following an ?intent=creator link gets no plans at
            all. Gated on `approved` first: this is the one block that carries
            Buy buttons, so it is where an unqualified visitor must stop. */}
        {!purchaseInFlight &&
          props.approved &&
          (props.intent !== "creator" || props.isCreator) && (
          <>
            {consentPendingCard && !guardianConsent && (
              <div className="st-planNote" style={{ marginTop: 16 }}>
                <p>Guardian confirmation is required before purchasing a paid plan.</p>
                <MinorConfirmation
                  value={guardianConsent}
                  onChange={(v) => {
                    setGuardianConsent(v);
                    if (v && consentPendingCard) {
                      const plan = consentPendingCard;
                      setConsentPendingCard(null);
                      handleCheckout(plan);
                    }
                  }}
                  minor={props.isMinor}
                />
              </div>
            )}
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
              planChangePlan={planChangePlan}
              onCheckout={handlePlanCardAction}
              isCheckingOutCard={isCheckingOutCard}
              checkoutError={checkoutError}
              config={props.config}
              selectedPlan={selectedPlan}
              onSelectPlan={setSelectedPlan}
            />

            <div className="st-planNote" style={{ marginTop: 16 }}></div>

            <div className="st-eliteWrap">
              <EliteStrip
                plans={props.plans}
                currentPlanName={props.plans.find((p) => p.id === plan)?.name}
                onSwitched={refresh}
              />
            </div>

            <ComparisonTable plans={props.plans} currentPlan={plan} />
          </>
        )}

        {/* Trust strip - highlighted box */}
        <div className="st-offerTrust">
          {TRUST_ITEMS.map((item) => (
            <span key={item.label} className="st-offerTrustItem">
              {item.icon} {t[`billing.trust_${item.key}`] ?? item.label}
            </span>
          ))}
        </div>

        {/* Creator application  -  only on the creator funnel, and only until approved. */}
        {!purchaseInFlight && props.intent === "creator" && !props.isCreator && (
          <CreatorApplication
            subscriptionPlan={plan}
            subscriptionStatus={status}
            onSubmitted={refresh}
            onCheckout={handleCheckout}
            plans={props.plans}
            approved={props.approved}
            isMinor={props.isMinor}
          />
        )}

        {/* Read-only plan detail last: by now the visitor has seen their
            application status and the form itself, so prices land as reference
            material rather than an invitation to check out. */}
        {!purchaseInFlight && !props.approved && <ReadOnlyPlans plans={props.plans} />}

        <p className="st-footnote">{t["billing.footnote"]}</p>

        {/* FAQ */}
        <section className="st-faq">
          {FALLBACK_FAQ.map((item, i) => (
            <details key={item.q} className="st-faqItem">
              <summary className="st-faqQ">{t[`billing.faq.${i + 1}.q`]}</summary>
              <p className="st-faqA">{t[`billing.faq.${i + 1}.a`]}</p>
            </details>
          ))}
        </section>
      </div>
    </div>
  );
}