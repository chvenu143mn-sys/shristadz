"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/Toast";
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
import {
  annualPerMonth,
  planDisplayName,
  rupees,
  type PlanOffer,
} from "@/lib/plan-presentation";
import type { BillingCycle, PricingConfig } from "@/lib/pricing-types";
import "@/features/settings/settings.css";
import "@/features/settings/billing.css";
import "@/features/auth/auth.css";

type CategoryOpt = { id: string; name: string };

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

const PLAN_RANK: Record<PlanId, number> = { FREE: 0, PRO: 1, GOLD: 2, ELITE: 3 };

const STATUS_LABELS: Record<PlanStatus, string> = {
  NONE: "No plan",
  ACTIVE: "Active",
  PAST_DUE: "Payment due",
  CANCELLED: "Cancelled",
  EXPIRED: "Expired",
  REFUNDED: "Refunded",
  CHARGEBACK: "Disputed",
};

/** Identity framing, not feature framing: who you get to be on this tier. */
const TIER_FOR: Record<PlanId, string> = {
  FREE: "For finding out whether people buy through your videos.",
  PRO: "For creators who publish on a schedule and watch what converts.",
  GOLD: "For creators who publish daily and decide from the numbers.",
  ELITE: "For established creators working directly with brands.",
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

function CreatorApplication({
  subscriptionPlan,
  subscriptionStatus,
  onSubmitted,
  plans,
}: {
  subscriptionPlan: string;
  subscriptionStatus: string;
  onSubmitted: () => void;
  plans: PlanOffer[];
}) {
  const router = useRouter();
  const { toast } = useToast();
  type Phase = "plan" | "form" | "submitted" | "review";
  const [phase, setPhase] = useState<Phase>("plan");
  const [selectedPlan, setSelectedPlan] = useState<PlanId>(
    subscriptionPlan === "FREE" ? "PRO" : (subscriptionPlan as PlanId)
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [categories, setCategories] = useState<CategoryOpt[]>([]);
  const [existingApplication, setExistingApplication] = useState<any>(null);

  const [displayName, setDisplayName] = useState("");
  const [tagline, setTagline] = useState("");
  const [bio, setBio] = useState("");
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [instagramHandle, setInstagramHandle] = useState("");
  const [youtubeHandle, setYoutubeHandle] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [contentSampleUrl, setContentSampleUrl] = useState("");
  const [contentSampleType, setContentSampleType] = useState<string | null>(null);

  useEffect(() => {
    async function loadApplication() {
      try {
        const res = await fetch("/api/creator/application", { cache: "no-store" });
        if (res.ok) {
          const json = await res.json();
          if (json.application) {
            setExistingApplication(json.application);
            if (json.application.status === "APPROVED") {
              setPhase("submitted");
              onSubmitted();
            } else if (json.application.status === "REJECTED") {
              setPhase("form");
            } else if (
              json.application.status === "PENDING" ||
              json.application.status === "REVIEW"
            ) {
              // Under review: stay visible with a status banner instead of
              // falling through to the plan list (which hid the pending state
              // on every reload). Do NOT call onSubmitted — the parent hides
              // this component once submitted is signalled.
              setPhase("review");
            }
          }
        }
      } catch {
        // silent
      }
    }

    async function loadCategories() {
      try {
        const res = await fetch("/api/categories", { cache: "no-store" });
        if (res.ok) {
          const json = await res.json();
          setCategories((prev) => {
            const next = json.categories ?? [];
            return JSON.stringify(prev) === JSON.stringify(next) ? prev : next;
          });
        }
      } catch {
        // silent
      }
    }

    void loadApplication();
    void loadCategories();
  }, [onSubmitted]);

  const handlePlanSelect = (plan: PlanId) => {
    setSelectedPlan(plan);
    setError(null);

    if (plan === "FREE") {
      setPhase("form");
      return;
    }

    if (subscriptionPlan === plan && subscriptionStatus === "ACTIVE") {
      setPhase("form");
      return;
    }

    if (plan === "PRO" || plan === "GOLD") {
      router.push("/settings/billing");
      return;
    }

    setPhase("form");
  };

  const handleApply = async () => {
    if (!displayName.trim() || displayName.trim().length < 2) {
      setError("Display name must be at least 2 characters.");
      return;
    }
    if (displayName.trim().length > 50) {
      setError("Display name must be 50 characters or less.");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/creator/application", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName: displayName.trim(),
          tagline: tagline.trim() || null,
          bio: bio.trim() || null,
          categoryId: categoryId || null,
          instagramHandle: instagramHandle.trim() || null,
          youtubeHandle: youtubeHandle.trim() || null,
          websiteUrl: websiteUrl.trim() || null,
          contentSampleUrl: contentSampleUrl.trim() || null,
          contentSampleType: contentSampleType,
        }),
      });

      const json = await res.json();

      if (!res.ok) {
        setError(json?.error?.message || "Could not submit your application.");
        setSubmitting(false);
        return;
      }

      setPhase("review");
      onSubmitted();
      toast("Your creator application is under review.");
    } catch {
      setError("Network error. Please try again.");
      setSubmitting(false);
    }
  };

  if (phase === "submitted") {
    return null;
  }

  if (phase === "review") {
    return (
      <section className="st-rise st-rise--3" role="status">
        <h2 className="au-title" style={{ margin: 0, marginBottom: 4 }}>
          Application under review
        </h2>
        <p className="au-sub" style={{ marginTop: 4, marginBottom: 0 }}>
          We received your creator application and will notify you once it is
          reviewed. You can upload as soon as it is approved.
        </p>
      </section>
    );
  }

  if (phase === "form") {
    return (
      <section className="st-rise st-rise--3">
        <h2 className="au-title" style={{ margin: 0, marginBottom: 4 }}>
          {existingApplication?.status === "REJECTED"
            ? "Update your application"
            : "Apply to be a creator"}
        </h2>
        <p className="au-sub" style={{ marginTop: 4, marginBottom: 16 }}>
          {existingApplication?.status === "REJECTED"
            ? "Update your details so we can re-review your application."
            : "Fill in your details so we can verify your account and get you publishing."}
        </p>

        <div className="au-form">
          <div className="au-field">
            <input
              type="text"
              className="au-fieldBox"
              placeholder="Display name"
              value={displayName || existingApplication?.displayName || ""}
              onChange={(e) => setDisplayName(e.target.value)}
              maxLength={50}
            />
            {error && <p className="au-fieldError" role="alert">{error}</p>}
          </div>

          <div className="au-field">
            <input
              type="text"
              className="au-fieldBox"
              placeholder="Tagline (e.g. Beauty reviews & hauls)"
              value={tagline || existingApplication?.tagline || ""}
              onChange={(e) => setTagline(e.target.value)}
              maxLength={80}
            />
          </div>

          <div className="au-field">
            <textarea
              className="au-fieldBox"
              placeholder="Bio"
              value={bio || existingApplication?.bio || ""}
              onChange={(e) => setBio(e.target.value)}
              rows={3}
              maxLength={300}
              style={{ resize: "vertical" }}
            />
          </div>

          <div className="au-field">
            <select
              className="au-fieldBox"
              value={categoryId || existingApplication?.categoryId || ""}
              onChange={(e) => setCategoryId(e.target.value || null)}
            >
              <option value="">Select a content category</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="au-field">
            <input
              type="text"
              className="au-fieldBox"
              placeholder="Instagram handle"
              value={instagramHandle || existingApplication?.instagramHandle || ""}
              onChange={(e) => setInstagramHandle(e.target.value)}
            />
          </div>

          <div className="au-field">
            <input
              type="text"
              className="au-fieldBox"
              placeholder="YouTube handle"
              value={youtubeHandle || existingApplication?.youtubeHandle || ""}
              onChange={(e) => setYoutubeHandle(e.target.value)}
            />
          </div>

          <div className="au-field">
            <input
              type="url"
              className="au-fieldBox"
              placeholder="Website URL (optional)"
              value={websiteUrl || existingApplication?.websiteUrl || ""}
              onChange={(e) => setWebsiteUrl(e.target.value)}
            />
          </div>

          <div className="au-field">
            <input
              type="url"
              className="au-fieldBox"
              placeholder="Content sample URL"
              value={contentSampleUrl || existingApplication?.contentSampleUrl || ""}
              onChange={(e) => setContentSampleUrl(e.target.value)}
            />
          </div>

          <div className="au-field">
            <select
              className="au-fieldBox"
              value={contentSampleType || ""}
              onChange={(e) => setContentSampleType(e.target.value || null)}
            >
              <option value="">Content type</option>
              <option value="video">Video review</option>
              <option value="haul">Haul</option>
              <option value="demo">Demo/tutorial</option>
            </select>
          </div>
        </div>

        <div className="au-onboardingFooter">
          <button
            type="button"
            onClick={handleApply}
            disabled={submitting}
            className="au-btn au-btn--primary"
          >
            {submitting
              ? "Submitting…"
              : existingApplication
                ? "Update application"
                : "Submit application"}
          </button>
          <button
            type="button"
            onClick={() => setPhase("plan")}
            className="au-btn au-btn--ghost"
            style={{ marginTop: 8 }}
          >
            Back to plans
          </button>
        </div>
      </section>
    );
  }

  // Plan selection phase — shown when the user is not yet a creator
  const planState = (id: PlanId) => ({
    applied: subscriptionPlan === id,
    active: subscriptionPlan === id && subscriptionStatus === "ACTIVE",
  });
  const planOffers = plans
    .filter((p) => p.id !== "ELITE")
    .map((p) => ({
      id: p.id,
      name: p.nameOverride ?? p.name,
      tagline: p.summary ?? TIER_FOR[p.id],
      price: planState(p.id).active ? "Active" : p.id === "FREE" ? "Free" : p.price,
      features: p.features,
      recommended: p.id === "PRO",
      ...planState(p.id),
    }));

  return (
    <section className="sub-apply" id="become-creator">
      <div className="sub-applyHead">
        <div>
          <h2 className="sub-applyTitle">Become a creator</h2>
          <p className="sub-applySub">
            Choose a plan to unlock your creator workspace and start publishing product videos.
          </p>
        </div>
        <p className="sub-applyCurrent">
          Current: {planDisplayName(subscriptionPlan as PlanId)} ·{" "}
          {STATUS_LABELS[subscriptionStatus as PlanStatus] ?? subscriptionStatus}
        </p>
      </div>

      <div className="sub-applyList">
        {planOffers.map((plan) => (
          <button
            key={plan.id}
            type="button"
            onClick={() => handlePlanSelect(plan.id)}
            className="sub-applyCard"
            data-sel={selectedPlan === plan.id}
          >
            <div className="sub-applyCardTop">
              <div>
                <div className="sub-applyPlan">
                  {plan.name}
                  {plan.recommended && <span className="sub-applyRec">Recommended</span>}
                </div>
                <p className="sub-applyTag">{plan.tagline}</p>
              </div>
              <div className="sub-applyPrice">{plan.price}</div>
            </div>

            <div className="sub-applyFeats">
              {plan.features.map((f) => (
                <div key={f} className="sub-applyFeat">
                  <Check size={14} strokeWidth={2.5} aria-hidden />
                  <span>{f}</span>
                </div>
              ))}
            </div>

            {plan.applied && plan.active ? (
              <div className="sub-applyState sub-applyState--active">Active plan</div>
            ) : plan.applied ? (
              <div className="sub-applyState sub-applyState--applied">Applied</div>
            ) : null}
          </button>
        ))}
      </div>
    </section>
  );
}

type RazorpayWindow = Window & {
  Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
};

let checkoutJsPromise: Promise<void> | null = null;
function loadCheckoutJs(): Promise<void> {
  if (!checkoutJsPromise) {
    checkoutJsPromise = new Promise((resolve, reject) => {
      const existing = document.querySelector<HTMLScriptElement>("script[data-rzp-checkout]");
      if (existing) {
        existing.addEventListener("load", () => resolve());
        existing.addEventListener("error", () => reject(new Error("checkout.js failed")));
        return;
      }
      const s = document.createElement("script");
      s.src = "https://checkout.razorpay.com/v1/checkout.js";
      s.async = true;
      s.dataset.rzpCheckout = "";
      s.onload = () => resolve();
      s.onerror = () => reject(new Error("checkout.js failed"));
      document.body.appendChild(s);
    });
  }
  return checkoutJsPromise;
}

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
  const [checkoutPlan, setCheckoutPlan] = useState<PlanId | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [checkoutErrorPlan, setCheckoutErrorPlan] = useState<PlanId | null>(null);
  const [cancelState, setCancelState] = useState<"idle" | "confirming" | "processing" | "done">("idle");
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [justUpgraded, setJustUpgraded] = useState<null | "confirmed" | "mandate" | "delayed">(
    null
  );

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
    .map((id) => PLAN_RANK[id]);
  const highestSellableRank = sellableRanks.length ? Math.max(...sellableRanks) : -1;
  const isHighest =
    plan === "ELITE" || (highestSellableRank >= 0 && PLAN_RANK[plan] >= highestSellableRank);
  const mainPlans = plans.filter((p) => {
    if (p.id === "ELITE") return false;
    if (isEntitled) return PLAN_RANK[p.id] >= PLAN_RANK[plan];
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

  const canBuyTarget = PLAN_RANK[config.targetPlan] > PLAN_RANK[plan];

  async function handleCheckout(targetPlan: PlanId) {
    setCheckoutPlan(targetPlan);
    setCheckoutError(null);
    setCheckoutErrorPlan(null);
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
        setCheckoutPlan(null);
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
        description: `${card?.name ?? targetPlan} — ${card?.price} ${card?.cadence ?? ""}`.trim(),
        theme: { color: "#C93E17" },
        prefill: { name: prefill.name ?? "", email: prefill.email },
        handler: async (response: Record<string, string | undefined>) => {
          const { razorpay_payment_id, razorpay_subscription_id, razorpay_signature } = response;
          if (!razorpay_payment_id || !razorpay_subscription_id || !razorpay_signature) {
            return openHostedFallback();
          }
          try {
            const vr = await fetch("/api/billing/verify", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ razorpay_payment_id, razorpay_subscription_id, razorpay_signature }),
            });
            const vj = await vr.json();
            setCheckoutPlan(null);
            if (vr.ok && vj.ok) {
              router.refresh();
              setJustUpgraded(
                vj.subscriptionStatus === "authenticated" ? "mandate" : "confirmed"
              );
              toast(
                vj.subscriptionStatus === "authenticated"
                  ? "Payment received. Your plan activates once the UPI mandate is approved."
                  : "Payment received — your plan is activating"
              );
            } else {
              // The webhook is still the primary path — never claim failure
              // of money, only of this confirmation attempt.
              setJustUpgraded("delayed");
              toast("Payment received — confirmation is delayed; your plan activates automatically.");
            }
          } catch {
            setCheckoutPlan(null);
            setJustUpgraded("delayed");
            toast("Payment received — confirmation is delayed; your plan activates automatically.");
          }
        },
        modal: {
          ondismiss: () => {
            setCheckoutPlan(null);
            toast("Checkout closed — you have not been charged.");
          },
        },
      });
      rzp.open();
      setCheckoutPlan(null);
    } catch {
      setCheckoutError("Network error. Please try again.");
      setCheckoutErrorPlan(targetPlan);
      setCheckoutPlan(null);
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

  // Show "Payment processing" state when a pending checkout exists
  const isProcessing = Boolean(pendingCheckout);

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

        {justUpgraded && (
          <section className="sub-paid sub-in" role="status">
            <span className="sub-paidIcon">
              <Check size={17} strokeWidth={2.5} aria-hidden />
            </span>
            <div className="sub-paidBody">
              <h2 className="sub-paidTitle">
                {justUpgraded === "confirmed"
                  ? "Payment confirmed"
                  : justUpgraded === "mandate"
                    ? "Mandate submitted"
                    : "Payment received"}
              </h2>
              <p className="sub-paidText">
                {justUpgraded === "confirmed"
                  ? "Your subscription is active — the plan card below is now your live plan."
                  : justUpgraded === "mandate"
                    ? "Approve the UPI mandate in your banking app and your plan activates automatically."
                    : "Confirmation is delayed, but your plan activates automatically the moment it lands."}
              </p>
            </div>
            <button
              type="button"
              className="sub-paidDismiss"
              onClick={() => setJustUpgraded(null)}
            >
              Dismiss
            </button>
          </section>
        )}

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
              PLAN_RANK[card.id] > PLAN_RANK[plan] &&
              sellable(card.id, effectiveCycle);
            const features = [...card.features, ...(card.extraFeatures ?? [])];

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
                      onClick={() => handleCheckout(card.id)}
                      disabled={checkoutPlan === card.id}
                      className={`sub-btn ${
                        isTarget && status !== "PAST_DUE"
                          ? "sub-btn--primary"
                          : "sub-btn--secondary"
                      }`}
                    >
                      {checkoutPlan === card.id
                        ? "Starting…"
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
      </div>

      {canBuyTarget && target && (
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
            disabled={checkoutPlan === config.targetPlan}
            className="sub-btn sub-btn--primary"
          >
            {checkoutPlan === config.targetPlan ? "Starting…" : config.ctaLabel}
          </button>
        </div>
      )}
    </div>
  );
}