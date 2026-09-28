"use client";

import { useState, useEffect } from "react";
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
  STANDARD_PRICE_PAISE,
  planDisplayName,
  rupees,
  type PlanOffer,
} from "@/lib/plan-presentation";
import type { BillingCycle, PricingConfig } from "@/lib/pricing-types";
import "@/features/settings/settings.css";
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
    <span className={`st-cmpMark${on ? " st-cmpMark--on" : ""}`}>
      {on ? (
        <Check size={15} strokeWidth={2.5} aria-label="Included" />
      ) : (
        <Minus size={15} strokeWidth={2.5} aria-label="Not included" />
      )}
    </span>
  );
}

function initials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

function CreatorApplication({
  subscriptionPlan,
  subscriptionStatus,
  onSubmitted,
}: {
  subscriptionPlan: string;
  subscriptionStatus: string;
  onSubmitted: () => void;
}) {
  const router = useRouter();
  const { toast } = useToast();
  type Phase = "plan" | "form" | "submitted";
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
          setCategories(json.categories ?? []);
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

      setPhase("submitted");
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
  const planOffers = [
    {
      id: "FREE" as PlanId,
      name: "Free",
      tagline: "Start sharing right away",
      price: "Free",
      features: ["4 videos per month", "720p uploads", "Standard review queue"],
      recommended: false,
      ...planState("FREE"),
    },
    {
      id: "PRO" as PlanId,
      name: "Creator Silver",
      tagline: "Best for active creators",
      price: planState("PRO").active ? "Active" : rupees(STANDARD_PRICE_PAISE.PRO ?? 0),
      features: [
        "20 videos per month",
        "1080p uploads",
        "Priority review queue",
        "Full analytics",
        "Verified badge",
      ],
      recommended: true,
      ...planState("PRO"),
    },
    {
      id: "GOLD" as PlanId,
      name: "Creator Gold",
      tagline: "For creators who publish daily",
      price: planState("GOLD").active ? "Active" : rupees(STANDARD_PRICE_PAISE.GOLD ?? 0),
      features: [
        "60 videos per month",
        "1080p uploads",
        "Priority review queue",
        "Full analytics",
        "Verified badge",
      ],
      recommended: false,
      ...planState("GOLD"),
    },
  ];

  return (
    <section className="st-rise st-rise--3" id="become-creator">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 }}>
        <div>
          <h2 className="au-title" style={{ margin: 0 }}>
            Become a creator
          </h2>
          <p className="au-sub" style={{ marginTop: 4 }}>
            Choose a plan to unlock your creator workspace and start publishing product videos.
          </p>
        </div>
        <div style={{ fontSize: 14, color: "var(--au-ink-2)" }}>
          Current: {subscriptionPlan} ({subscriptionStatus})
        </div>
      </div>

      <div style={{ width: "100%", marginTop: 16 }}>
        {planOffers.map((plan) => (
          <button
            key={plan.id}
            type="button"
            onClick={() => handlePlanSelect(plan.id)}
            className="au-card"
            style={{
              border: selectedPlan === plan.id ? "1px solid var(--au-accent)" : "1px solid var(--au-line)",
              marginBottom: 12,
              cursor: "pointer",
              textAlign: "left",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 }}>
              <div>
                <h3
                  style={{
                    margin: 0,
                    fontSize: 15,
                    fontWeight: 700,
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                  }}
                >
                  {plan.name}
                  {plan.recommended && (
                    <span
                      style={{
                        fontSize: 11,
                        fontWeight: 600,
                        padding: "2px 8px",
                        borderRadius: 999,
                        background: "rgba(255,106,0,0.15)",
                        color: "var(--au-accent)",
                      }}
                    >
                      Recommended
                    </span>
                  )}
                </h3>
                <p style={{ margin: "4px 0 0", fontSize: 13, color: "var(--au-ink-2)" }}>
                  {plan.tagline}
                </p>
              </div>
              <div style={{ fontSize: 18, fontWeight: 700, color: "var(--au-ink)" }}>
                {plan.price}
              </div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 4, marginTop: 12 }}>
              {plan.features.map((f) => (
                <div
                  key={f}
                  style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}
                >
                  <Check size={14} style={{ color: "var(--au-success)" }} />
                  <span>{f}</span>
                </div>
              ))}
            </div>

            <div style={{ marginTop: 12 }}>
              {plan.applied && plan.active ? (
                <span
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    padding: "4px 10px",
                    borderRadius: 999,
                    background: "rgba(255,106,0,0.15)",
                    color: "var(--au-accent)",
                  }}
                >
                  Active plan
                </span>
              ) : plan.applied ? (
                <span style={{ fontSize: 12, color: "var(--au-ink-2)" }}>Applied</span>
              ) : null}
            </div>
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

  const multiple =
    free && target && free.videoLimit > 0
      ? Math.round(target.videoLimit / free.videoLimit)
      : null;

  const [activeTier, setActiveTier] = useState<PlanId>(config.targetPlan);
  const [cmpOpen, setCmpOpen] = useState(false);
  const [cycle, setCycle] = useState<BillingCycle>(config.defaultCycle);
  const [checkoutPlan, setCheckoutPlan] = useState<PlanId | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [checkoutErrorPlan, setCheckoutErrorPlan] = useState<PlanId | null>(null);
  const [cancelState, setCancelState] = useState<"idle" | "confirming" | "processing" | "done">("idle");
  const [cancelError, setCancelError] = useState<string | null>(null);

  /** A cycle is sellable only when the SERVER catalog resolves it. */
  function sellable(cardId: PlanId, c: BillingCycle): boolean {
    if (cardId === "FREE" || cardId === "ELITE") return false;
    return purchasable[cardId]?.[c === "annual" ? "annual" : "monthly"] ?? false;
  }

  const annualSellable = plans.some((p) => p.hasAnnual && sellable(p.id, "annual"));
  // If nothing can actually be bought yearly, never present the option.
  const effectiveCycle: BillingCycle = annualSellable && cycle === "annual" ? "annual" : "monthly";

  const hero = exhausted
    ? {
        eyebrow: "Out of uploads",
        title: "You've used all your uploads this month.",
        sub: `Free resets next month. Creator Silver gives you ${target?.videoLimit ?? 20} a month so a busy week never stops you publishing.`,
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
        theme: { color: "#FF6A00" },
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
              toast(
                vj.subscriptionStatus === "authenticated"
                  ? "Payment received. Your plan activates once the UPI mandate is approved."
                  : "Payment received — your plan is activating"
              );
            } else {
              // The webhook is still the primary path — never claim failure
              // of money, only of this confirmation attempt.
              toast("Payment received — confirmation is delayed; your plan activates automatically.");
            }
          } catch {
            setCheckoutPlan(null);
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
          <section className="st-dun st-rise" role="alert">
            <span className="st-dunIcon">
              <AlertTriangle size={18} strokeWidth={2.2} aria-hidden />
            </span>
            <div className="st-dunBody">
              <h2 className="st-dunTitle">Your last payment didn&apos;t go through</h2>
              <p className="st-dunText">
                Paid features are paused until it does. Your videos, analytics and uploads are all
                still there — nothing was deleted.
              </p>
              <div className="st-dunActions">
                {dunning?.retryUrl ? (
                  <a href={dunning.retryUrl} rel="noopener" className="st-btn st-btn--primary">
                    Retry payment
                  </a>
                ) : (
                  <a
                    href={`mailto:${dunning?.supportEmail ?? "support@getnayi.com"}?subject=Payment%20issue`}
                    className="st-btn st-btn--primary"
                  >
                    Contact support
                  </a>
                )}
                <a
                  href={`mailto:${dunning?.supportEmail ?? "support@getnayi.com"}?subject=Payment%20issue`}
                  className="st-btn st-btn--secondary"
                >
                  Get help
                </a>
              </div>
            </div>
          </section>
        )}

        {isProcessing && (
          <section className="st-processing st-rise" role="status" aria-live="polite">
            <span className="st-processingIcon">
              <Sparkles size={18} strokeWidth={2.2} aria-hidden />
            </span>
            <div className="st-processingBody">
              <h2 className="st-processingTitle">Payment in progress</h2>
              <p className="st-processingText">
                Your subscription checkout is being set up. The page will update automatically once payment is confirmed.
              </p>
            </div>
          </section>
        )}

        {isEntitled ? (
          <section className="st-priceCurrent st-rise" aria-labelledby="current-plan">
            <div className="st-priceCurrentTop">
              <div>
                <h2 id="current-plan" className="st-priceCurrentName">
                  {plans.find((p) => p.id === plan)?.nameOverride ?? planDisplayName(plan)}
                </h2>
                <p className="st-priceCurrentMeta">
                  {renewsAt
                    ? `Renews ${formatDate(renewsAt)}`
                    : "Active, with no upcoming renewal date on file."}
                </p>
              </div>
              <span
                className={`st-planStatus${
                  status === "ACTIVE" ? " st-planStatus--ok" : " st-planStatus--bad"
                }`}
              >
                {STATUS_LABELS[status]}
              </span>
            </div>

            <div style={{ marginTop: 22 }}>
              <div className="st-priceBarTop">
                <span className="st-priceBarLabel">
                  Videos this month · {entitlements.maxResolution}
                </span>
                <span className="st-priceBarValue">
                  {quota.used} / {quota.limit}
                </span>
              </div>
              <div
                className="st-priceBar"
                role="progressbar"
                aria-valuenow={quota.used}
                aria-valuemin={0}
                aria-valuemax={quota.limit}
                aria-label="Monthly upload allowance used"
              >
                <div
                  className={`st-priceBarFill${exhausted ? " st-priceBarFill--full" : ""}`}
                  style={{ width: `${usedPct}%` }}
                />
              </div>
              <p className="st-priceBarHint">
                {exhausted
                  ? "You have used your full allowance. It resets at the start of next month."
                  : `${quota.remaining} ${quota.remaining === 1 ? "upload" : "uploads"} left this month.`}
              </p>
            </div>

            {isEntitled && (cancelState === "idle" || cancelState === "confirming") && (
              <div className="st-cancelSection">
                <button
                  type="button"
                  onClick={() => setCancelState("confirming")}
                  className="st-btn st-btn--secondary"
                  style={{ width: "100%" }}
                >
                  Cancel subscription
                </button>
              </div>
            )}

            {(cancelState === "confirming" || cancelState === "processing") && (
              <div className="st-cancelConfirm st-rise">
                <p className="st-cancelText">
                  Your subscription will remain active until the end of the billing period.
                  You will not be charged again.
                </p>
                <div className="st-cancelActions">
                  <button
                    type="button"
                    onClick={handleCancel}
                    disabled={cancelState === "processing"}
                    className="st-btn st-btn--primary"
                    style={{ flex: 1 }}
                  >
                    {cancelState === "processing" ? "Cancelling…" : "Confirm cancellation"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCancelState("idle")}
                    className="st-btn st-btn--secondary"
                    style={{ flex: 1 }}
                  >
                    Keep subscription
                  </button>
                </div>
                {cancelError && (
                  <p className="st-priceTierHint" style={{ color: "var(--st-error)" }}>
                    {cancelError}
                  </p>
                )}
              </div>
            )}

            {cancelState === "done" && (
              <div className="st-cancelDone">
                <Check size={16} strokeWidth={2.5} style={{ color: "var(--au-success)" }} />
                <span>Subscription will be cancelled at the end of the billing period.</span>
              </div>
            )}
          </section>
        ) : (
          <section className="st-priceHero st-rise">
            <span className="st-priceEyebrow">{hero.eyebrow}</span>
            <h2 className="st-priceH1">{hero.title}</h2>
            <p className="st-priceSub">{hero.sub}</p>
            <div className="st-priceHeroRule" />
          </section>
        )}

        {!isEntitled && annualSellable && (
          <div className="st-cycleWrap st-rise">
            <div className="st-cycle" role="tablist" aria-label="Billing period">
              <span className="st-cyclePill" data-annual={effectiveCycle === "annual"} aria-hidden />
              {(["monthly", "annual"] as BillingCycle[]).map((c) => (
                <button
                  key={c}
                  type="button"
                  role="tab"
                  aria-selected={effectiveCycle === c}
                  className={`st-cycleBtn${effectiveCycle === c ? " st-cycleBtn--on" : ""}`}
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
                    <span className="st-cycleSave">−{target.annualSavePercent}%</span>
                  ) : null}
                </button>
              ))}
            </div>
            {effectiveCycle === "annual" && config.annualNote && (
              <p className="st-cycleNote">{config.annualNote}</p>
            )}
          </div>
        )}

        <div className="st-priceSwitch" role="tablist" aria-label="Choose a plan">
          {plans.map((p) => (
            <button
              key={p.id}
              type="button"
              role="tab"
              aria-selected={activeTier === p.id}
              className={`st-priceSwitchBtn${activeTier === p.id ? " st-priceSwitchBtn--on" : ""}`}
              onClick={() => setActiveTier(p.id)}
              onKeyDown={(e) => {
                if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
                e.preventDefault();
                const i = plans.findIndex((x) => x.id === p.id);
                const next =
                  e.key === "ArrowRight"
                    ? plans[(i + 1) % plans.length]
                    : plans[(i - 1 + plans.length) % plans.length];
                setActiveTier(next.id);
              }}
            >
              {p.nameOverride ?? p.name}
            </button>
          ))}
        </div>

        <div className="st-priceGrid">
          {plans.map((card, i) => {
            const isCurrent = card.id === plan;
            const isTarget = card.id === config.targetPlan;
            const annualAvailable = sellable(card.id, "annual");
            const useAnnual = effectiveCycle === "annual" && annualAvailable && card.hasAnnual;
            const canAct =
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
                className={`st-priceTier${isTarget && !isCurrent ? " st-priceTier--target" : ""}${
                  activeTier === card.id ? "" : " st-priceTier--off"
                } st-rise st-rise--${i + 1}`}
              >
                {isTarget && !isCurrent && card.badge && (
                  <span className="st-priceTierBadge">{card.badge}</span>
                )}

                <div className="st-priceTierHead">
                  <h3 className="st-priceTierName">{card.nameOverride ?? card.name}</h3>
                </div>
                <p className="st-priceTierFor">{card.summary ?? TIER_FOR[card.id]}</p>

                <div className="st-priceAmount">
                  {was && <span className="st-priceWas">{was}</span>}
                  <span className="st-priceNum">{amount}</span>
                  <span className="st-pricePer">{per}</span>
                </div>
                {perMonthHint && <p className="st-pricePerMonth">{perMonthHint}</p>}
                {!showAnnual && !isCurrent && introHints[card.id] && (
                  <p className="st-priceTierHint">
                    First month {rupees(introHints[card.id]!.firstPaise)} via UPI AutoPay, then{" "}
                    {rupees(introHints[card.id]!.thenPaise)}/month
                  </p>
                )}

                {isTarget && !isCurrent && saveLabel && (
                  <span className="st-priceSave">
                    <TrendingUp size={12} strokeWidth={2.4} aria-hidden />
                    {saveLabel}
                  </span>
                )}

                <ul className="st-priceList">
                  {features.map((f) => (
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
                      onClick={() => handleCheckout(card.id)}
                      disabled={checkoutPlan === card.id}
                      className={`st-btn ${isTarget ? "st-btn--primary" : "st-btn--secondary"}`}
                    >
                      {checkoutPlan === card.id
                        ? "Starting…"
                        : isTarget
                          ? config.ctaLabel
                          : `Start ${card.nameOverride ?? card.name}`}
                    </button>
                    {isTarget && <p className="st-priceTierHint">{config.ctaReassurance}</p>}
                    {checkoutError && checkoutErrorPlan === card.id && (
                      <p className="st-priceTierHint" role="alert" style={{ color: "var(--st-error)" }}>
                        {checkoutError}
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="st-priceTierNote">
                    {isCurrent
                      ? "Your current plan."
                      : card.id === "ELITE"
                        ? "By invitation — keep earning to qualify."
                        : card.id !== "FREE"
                          ? "Included in your current plan."
                          : "Included on every account."}
                  </p>
                )}
                {card.id === "ELITE" && !isCurrent && (
                  <div className="st-priceTierCta">
                    <a
                      href="mailto:support@getnayi.com?subject=Elite%20invite%20request"
                      className="st-btn st-btn--secondary"
                    >
                      Request an invite
                    </a>
                  </div>
                )}
              </article>
            );
          })}
        </div>

        <div className="st-offerTrust" style={{ marginTop: 26, justifyContent: "flex-start" }}>
          <span className="st-offerTrustItem">
            <ShieldCheck size={14} strokeWidth={2} aria-hidden />
            Payments secured by Razorpay
          </span>
          <span className="st-offerTrustItem">
            <Smartphone size={14} strokeWidth={2} aria-hidden />
            UPI AutoPay, cards, netbanking
          </span>
          <span className="st-offerTrustItem">
            <CalendarX size={14} strokeWidth={2} aria-hidden />
            Cancel anytime
          </span>
        </div>

        {config.testimonials.length > 0 && (
          <section className="st-rise st-rise--2">
            <div className="st-quotes">
              {config.testimonials.slice(0, 3).map((t) => (
                <figure key={t.id} className="st-quote" style={{ margin: 0 }}>
                  <div className="st-quoteHead">
                    <span className="st-quoteAvatar">
                      {t.avatarUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={t.avatarUrl} alt="" loading="lazy" />
                      ) : (
                        initials(t.name)
                      )}
                    </span>
                    <figcaption className="st-quoteWho">
                      <div className="st-quoteName">
                        {t.name}
                        {t.isSample && <span className="st-sampleTag">Sample</span>}
                      </div>
                      <div className="st-quoteHandle">{t.handle}</div>
                    </figcaption>
                  </div>
                  <blockquote className="st-quoteBody" style={{ margin: "13px 0 0" }}>
                    “{t.quote}”
                  </blockquote>
                  {t.result && (
                    <span className="st-quoteResult">
                      <TrendingUp size={13} strokeWidth={2.2} aria-hidden />
                      {t.result}
                    </span>
                  )}
                </figure>
              ))}
            </div>
          </section>
        )}

        <section className="st-cmp st-rise st-rise--3" data-open={cmpOpen}>
          <button
            type="button"
            className="st-cmpHead"
            aria-expanded={cmpOpen}
            onClick={() => setCmpOpen((v) => !v)}
          >
            Compare plans in detail
            <ChevronDown size={16} strokeWidth={2} className="st-cmpChev" aria-hidden />
          </button>
          <table className={`st-cmpTable${cmpOpen ? "" : " st-cmpTable--off"}`}>
            <thead>
              <tr>
                <th scope="col" style={{ textAlign: "left" }}>
                  Feature
                </th>
                {plans.map((c) => (
                  <th key={c.id} scope="col" className={c.id === plan ? "st-cmpCurrent" : ""}>
                    {c.nameOverride ?? c.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Videos per month</th>
                {plans.map((c) => (
                  <td key={c.id} className={c.id === plan ? "st-cmpCurrent" : ""}>
                    {c.videoLimit.toLocaleString("en-IN")}
                  </td>
                ))}
              </tr>
              <tr>
                <th scope="row">Max upload quality</th>
                {plans.map((c) => (
                  <td key={c.id} className={c.id === plan ? "st-cmpCurrent" : ""}>
                    {c.maxResolution}
                  </td>
                ))}
              </tr>
              <tr>
                <th scope="row">Priority review</th>
                {plans.map((c) => (
                  <td key={c.id} className={c.id === plan ? "st-cmpCurrent" : ""}>
                    <Mark on={c.priorityModeration} />
                  </td>
                ))}
              </tr>
              <tr>
                <th scope="row">Creator analytics</th>
                {plans.map((c) => (
                  <td key={c.id} className={c.id === plan ? "st-cmpCurrent" : ""}>
                    <Mark on={c.analytics} />
                  </td>
                ))}
              </tr>
              <tr>
                <th scope="row">Verified badge</th>
                {plans.map((c) => (
                  <td key={c.id} className={c.id === plan ? "st-cmpCurrent" : ""}>
                    <Mark on={c.verifiedBadge} />
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </section>

        <section className="st-rise st-rise--3">
          <div className="st-faq">
            {FAQ.map((item) => (
              <details key={item.q} className="st-faqItem">
                <summary className="st-faqQ">{item.q}</summary>
                <p className="st-faqA">{item.a}</p>
              </details>
            ))}
          </div>
        </section>

        <p className="st-planFoot" style={{ paddingTop: 28 }}>
          Access unlocks as soon as your payment is confirmed, and stays active until the end of the
          period you paid for. Razorpay processes the payment; card details never reach our servers.
        </p>
      </div>

      {canBuyTarget && target && (
        <div className="st-priceSticky">
          <div className="st-priceStickyBody">
            <p className="st-priceStickyPrice">
              {effectiveCycle === "annual" && target.annualPricePaise !== null
                ? rupees(target.annualPricePaise)
                : target.price}
              <span className="st-pricePer">
                {effectiveCycle === "annual" ? "per year" : target.cadence}
              </span>
            </p>
            <p className="st-priceStickyMeta">{config.ctaReassurance}</p>
            {checkoutError && checkoutErrorPlan === config.targetPlan && (
              <p className="st-priceTierHint" role="alert" style={{ color: "var(--st-error)", marginTop: 4 }}>
                {checkoutError}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => handleCheckout(config.targetPlan)}
            disabled={checkoutPlan === config.targetPlan}
            className="st-btn st-btn--primary"
          >
            {checkoutPlan === config.targetPlan ? "Starting…" : config.ctaLabel}
          </button>
        </div>
      )}

      {!isCreator && !applicationSubmitted && (
        <div className="st-rise st-rise--3" style={{ padding: "24px 16px" }}>
          <CreatorApplication
            subscriptionPlan={plan}
            subscriptionStatus={status}
            onSubmitted={() => setApplicationSubmitted(true)}
          />
        </div>
      )}
    </div>
  );
}