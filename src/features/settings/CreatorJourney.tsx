"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/lib/ui/Toast";
import { apiErrorMessage } from "@/lib/api-error";
import type { Subscription, PlanId } from "@/lib/entitlements/types";
import type { PlanOffer } from "@/lib/plan-presentation";
import type { CreatorPathRow } from "@/lib/account-paths";
import { validateCreatorApplicationFields, CREATOR_AUDIENCE_SIZES, CREATOR_CONTENT_FORMATS, CREATOR_PUBLISH_FREQUENCIES, CREATOR_LANGUAGES } from "@/lib/applications";
import { colors as C, radius as R, spacing as S } from "@/design-system";
import { RazorpayWindow, loadCheckoutJs } from "@/lib/razorpay-checkout";
import { MinorConfirmation } from "@/components/MinorConfirmation";

/**
 * Premium Creator Journey (integrated): replaces the legacy creator funnel on
 * /settings/billing?intent=creator. Status-driven, Free = entry tier, paid
 * plans are upgrades shown only after approval.
 */

type Phase = "none" | "pending" | "changes" | "choose" | "active";

interface CreatorJourneyProps {
  subscription: Subscription;
  quota: { used: number; limit: number; remaining: number };
  plans: PlanOffer[];
  approved: boolean;
  creatorPath: CreatorPathRow;
  isCreator: boolean;
  /** Server-computed under-18 flag; renders the guardian confirmation checkbox. */
  isMinor?: boolean;
  prefill: { name: string | null; email: string };
}

const t = {
  pageTitle: { fontSize: 40, lineHeight: 1.12, fontWeight: 750, letterSpacing: "-0.03em", color: C.ink },
  pageTitleSub: { fontSize: 24, lineHeight: 1.25, fontWeight: 700, letterSpacing: "-0.02em", color: C.ink },
  sectionTitle: { fontSize: 20, lineHeight: 1.3, fontWeight: 700, letterSpacing: "-0.015em", color: C.ink },
  body: { fontSize: 16, lineHeight: 1.65, color: C.ink2 },
  small: { fontSize: 14, lineHeight: 1.55, color: C.ink3 },
  label: { fontSize: 12, letterSpacing: "0.1em", textTransform: "uppercase" as const, color: C.ink4 },
  metric: { fontSize: 34, lineHeight: 1.1, fontWeight: 750, letterSpacing: "-0.02em", color: C.ink },
};

const btnBase = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  minHeight: 52,
  padding: "0 28px",
  borderRadius: R.rmd,
  fontSize: 16,
  fontWeight: 650,
  cursor: "pointer",
  border: "1px solid transparent",
  transition: "background-color 150ms cubic-bezier(0.2,0.8,0.2,1)",
} as const;

const primary = { ...btnBase, background: C.accentCta, color: C.accentInk } as const;
const ghost = { ...btnBase, background: "transparent", color: C.ink, borderColor: C.lineStrong } as const;

function Card({ children, tone = "default", style }: { children: React.ReactNode; tone?: "default" | "highlight"; style?: React.CSSProperties }) {
  return (
    <div style={{ border: `1px solid ${tone === "highlight" ? C.lineStrong : C.line}`, borderRadius: R.rlg, background: C.surface, padding: `${S[6]}px`, width: "100%", ...style }}>
      {children}
    </div>
  );
}

function StatusBanner({ title, body, tone }: { title: string; body: string; tone: "pending" | "ok" | "warn" }) {
  const color = tone === "ok" ? C.success : tone === "warn" ? C.save : C.ink4;
  return (
    <Card style={{ display: "flex", gap: 20, alignItems: "flex-start" }}>
      <span aria-hidden style={{ width: 12, height: 12, borderRadius: R.full, background: color, marginTop: 7, flexShrink: 0 }} />
      <div style={{ maxWidth: 720 }}>
        <p style={{ margin: 0, fontSize: 20, fontWeight: 700, color: C.ink }}>{title}</p>
        <p style={{ ...t.body, margin: "6px 0 0" }}>{body}</p>
      </div>
    </Card>
  );
}

function StepPill({ label, active, done }: { label: string; active?: boolean; done?: boolean }) {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 10,
        padding: "8px 16px",
        borderRadius: R.full,
        border: `1px solid ${active ? C.accent : done ? C.lineStrong : C.line}`,
        color: active ? C.accent : done ? C.ink2 : C.ink4,
        fontSize: 14,
        fontWeight: 600,
        background: active ? C.accentSoft : "transparent",
        whiteSpace: "nowrap",
      }}
    >
      <span aria-hidden style={{ width: 8, height: 8, borderRadius: R.full, background: active ? C.accent : done ? C.success : C.ink4 }} />
      {label}
    </span>
  );
}

export default function CreatorJourney(props: CreatorJourneyProps) {
  const router = useRouter();
  const { toast } = useToast();
  const { subscription, quota, plans, prefill, isMinor, isCreator } = props;

  const paidEntitled = subscription.status === "ACTIVE" && subscription.plan !== "FREE";
  const freeEntry = props.approved && !paidEntitled;

  const phase: Phase = !props.isCreator
    ? props.creatorPath.state === "PENDING"
      ? "pending"
      : props.creatorPath.state === "NEEDS_CHANGES"
        ? "changes"
        : "none"
    : paidEntitled
      ? "active"
      : "choose";

  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [busyPlan, setBusyPlan] = useState<PlanId | null>(null);
  const [applyFormOpen, setApplyFormOpen] = useState(false);
  const [checkoutGuardianConsent, setCheckoutGuardianConsent] = useState(false);
  const [consentPendingPlan, setConsentPendingPlan] = useState<PlanId | null>(null);
  const [freeNotReady, setFreeNotReady] = useState(false);

  async function startCheckout(targetPlanId: PlanId) {
    setBusyPlan(targetPlanId);
    setCheckoutError(null);
    try {
      const res = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId: targetPlanId, cycle: "monthly", ...(checkoutGuardianConsent ? { guardianConsent: true } : {}) }),
      });
      const body = await res.json();
      if (!res.ok) {
        setCheckoutError(apiErrorMessage(body?.error, "Could not start checkout"));
        setBusyPlan(null);
        return;
      }
      const subscriptionId = body.subscriptionId as string | undefined;
      const keyId = body.keyId as string | undefined;
      const checkoutUrl = body.checkoutUrl as string | undefined;
      if (!subscriptionId || !keyId) {
        if (checkoutUrl) window.location.href = checkoutUrl;
        setBusyPlan(null);
        return;
      }
      await loadCheckoutJs();
      const RazorpayCtor = (window as unknown as RazorpayWindow).Razorpay;
      if (!RazorpayCtor) {
        if (checkoutUrl) window.location.href = checkoutUrl;
        setBusyPlan(null);
        return;
      }
      const card = plans.find((p) => p.id === targetPlanId);
      const rzp = new RazorpayCtor({
        key: keyId,
        subscription_id: subscriptionId,
        name: "Getnayi",
        description: `${card?.nameOverride ?? card?.name ?? targetPlanId} - ${card?.price ?? ""}`.trim(),
        theme: { color: C.accentCta },
        prefill: { name: prefill.name ?? "", email: prefill.email },
        handler: async (response: Record<string, string | undefined>) => {
          const { razorpay_payment_id, razorpay_subscription_id, razorpay_signature } = response;
          if (!razorpay_payment_id || !razorpay_subscription_id || !razorpay_signature) {
            if (checkoutUrl) window.location.href = checkoutUrl;
            return;
          }
          try {
            const vr = await fetch("/api/billing/verify", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ razorpay_payment_id, razorpay_subscription_id, razorpay_signature }),
            });
            const vj = await vr.json();
            if (vr.ok && vj.ok) {
              toast("Payment received - your plan is activating");
              setTimeout(() => router.refresh(), 1500);
            } else {
              toast("Payment received - confirmation is delayed; your plan activates automatically.");
            }
          } catch {
            toast("Payment received - confirmation is delayed; your plan activates automatically.");
          }
        },
        modal: {
          ondismiss: () => {
            setBusyPlan(null);
            toast("Checkout closed - you have not been charged.");
          },
        },
      } as any);
      rzp.open();
      setBusyPlan(null);
    } catch {
      setBusyPlan(null);
      setCheckoutError("Network error. Please try again.");
    }
  }

  const startFree = () => {
    // The workspace is gated on creator capability; pushing blind would bounce
    // (workspace → /become-creator → here) and look like a dead button. So
    // open it only when it can open, otherwise say why in place.
    if (isCreator) {
      router.push("/creator/workspace");
    } else {
      setFreeNotReady(true);
    }
  };

  // Minors must confirm guardian consent before a paid checkout starts. The
  // prompt is hidden until they actually try to buy, so the plan page stays
  // clean; once ticked, the checkout proceeds immediately.
  const requestCheckout = async (plan: PlanId) => {
    if (isMinor && !checkoutGuardianConsent) {
      setConsentPendingPlan(plan);
      return;
    }
    await startCheckout(plan);
  };

  const planCard = (id: PlanId) => plans.find((p) => p.id === id);
  const silver = planCard("PRO");
  const gold = planCard("GOLD");
  const free = planCard("FREE");

  return (
    <div style={{ width: "100%", maxWidth: 960, margin: "0 auto", padding: "40px 40px 96px" }}>
      {/* Stepper */}
      <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 56 }}>
        {(["none", "pending", "choose", "active"] as Phase[]).map((p, i) => {
          const label = p === "none" ? "Apply" : p === "pending" ? "Review" : p === "choose" ? "Plan" : "Active";
          const active = phase === p;
          const done = ["none", "pending", "choose", "active"].indexOf(phase) > i;
          return (
            <span key={p} style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <StepPill label={label} active={active} done={done} />
              {i < 3 && <span aria-hidden style={{ color: C.ink4, fontSize: 18 }}>→</span>}
            </span>
          );
        })}
      </div>

      {phase === "none" && (
        applyFormOpen ? (
          <ApplicationForm
            mode="create"
            onDone={() => { setApplyFormOpen(false); router.refresh(); }}
            onCancel={() => setApplyFormOpen(false)}
            isMinor={isMinor}
          />
        ) : (
          <Landing onApply={() => setApplyFormOpen(true)} />
        )
      )}

      {phase === "pending" && (
        <section>
          <StatusBanner
            tone="pending"
            title="Application under review"
            body="A human reviewer is checking your application. You will get an email as soon as it is decided. No payment is needed at this stage."
          />
          <div style={{ marginTop: 32 }}>
            <p style={{ ...t.label, marginBottom: 20 }}>What happens next</p>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 24 }}>
              <Card><p style={{ ...t.sectionTitle, margin: "0 0 8px" }}>Review</p><p style={{ ...t.small, margin: 0 }}>Usually within a few days. We never auto-approve.</p></Card>
              <Card><p style={{ ...t.sectionTitle, margin: "0 0 8px" }}>Email</p><p style={{ ...t.small, margin: 0 }}>Approval and rejection are always communicated by email.</p></Card>
              <Card><p style={{ ...t.sectionTitle, margin: "0 0 8px" }}>Plans</p><p style={{ ...t.small, margin: 0 }}>Plan choice appears here only after approval.</p></Card>
            </div>
          </div>
        </section>
      )}

      {phase === "changes" && (
        <section>
          {applyFormOpen ? (
            <ApplicationForm
              mode="resubmit"
              onDone={() => { setApplyFormOpen(false); router.refresh(); }}
              onCancel={() => setApplyFormOpen(false)}
              isMinor={isMinor}
            />
          ) : (
            <>
              <StatusBanner tone="warn" title="Application needs changes" body="A reviewer left a note on your application. You can edit and resubmit as many times as needed." />
              <div style={{ marginTop: 32 }}>
                <button type="button" onClick={() => setApplyFormOpen(true)} style={primary}>
                  Review feedback and resubmit
                </button>
              </div>
            </>
          )}
        </section>
      )}

      {phase === "choose" && (
        <>
          <section>
            <h1 style={{ ...t.pageTitle, marginBottom: 16 }}>You are approved</h1>
            <p style={{ ...t.body, maxWidth: 640 }}>Start free, upgrade when you are ready. You can switch or cancel at any time.</p>
          </section>
          <section style={{ marginTop: 36 }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 28 }}>
              <TierCard
                name={free?.nameOverride ?? "Free"}
                price="₹0"
                period="forever"
                features={free ? [...(free.extraFeatures ?? []), "4 videos a month", "720p uploads", "Community support"] : []}
                cta="Start free"
                badge={null}
                busy={false}
                onCta={startFree}
              />
              <TierCard
                name={silver?.nameOverride ?? "Silver"}
                price="₹399"
                period="/ month"
                features={silver ? [...(silver.extraFeatures ?? []), "20 videos a month", "1080p uploads", "Creator analytics"] : []}
                cta="Choose Silver"
                badge="Recommended"
                busy={busyPlan === "PRO"}
                onCta={() => void requestCheckout("PRO")}
              />
              <TierCard
                name={gold?.nameOverride ?? "Gold"}
                price="₹799"
                period="/ month"
                features={gold ? [...(gold.extraFeatures ?? []), "60 videos a month", "1080p uploads", "Priority review queue", "Verified badge"] : []}
                cta="Choose Gold"
                badge={null}
                busy={busyPlan === "GOLD"}
                onCta={() => void requestCheckout("GOLD")}
              />
            </div>
            {checkoutError && <p role="alert" style={{ ...t.small, marginTop: 20, color: C.error }}>{checkoutError}</p>}
            {consentPendingPlan && !checkoutGuardianConsent && (
              <div style={{ marginTop: 20 }}>
                <p style={{ ...t.small, marginBottom: 8, color: C.ink2 }}>
                  Guardian confirmation is required before purchasing a paid plan.
                </p>
                <MinorConfirmation
                  value={checkoutGuardianConsent}
                  onChange={(v) => {
                    setCheckoutGuardianConsent(v);
                    if (v && consentPendingPlan) {
                      const plan = consentPendingPlan;
                      setConsentPendingPlan(null);
                      void startCheckout(plan);
                    }
                  }}
                  minor={isMinor}
                />
              </div>
            )}
            <p style={{ ...t.small, marginTop: 20, color: C.ink3 }}>
              You will only be charged when you choose a paid plan. Free stays free.
            </p>
            {freeNotReady && (
              <p role="status" style={{ ...t.small, marginTop: 12, color: C.ink2 }}>
                Your Free plan is active. Your creator workspace opens once your creator
                application is approved.
              </p>
            )}
          </section>
        </>
      )}

      {phase === "active" && (
        <>
          <section>
            <StatusBanner tone="ok" title="Your creator account is active" body={`You are on ${paidEntitled ? subscription.plan : "Free"}. Here is your month at a glance.`} />
          </section>
          <section style={{ marginTop: 32 }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 24 }}>
              <Card><p style={{ ...t.label, margin: "0 0 12px" }}>Videos this month</p><p style={{ ...t.metric, margin: 0 }}>{quota.used} / {quota.limit}</p></Card>
              <Card><p style={{ ...t.label, margin: "0 0 12px" }}>Plan</p><p style={{ ...t.metric, margin: 0 }}>{paidEntitled ? subscription.plan : "Free"}</p></Card>
              <Card><p style={{ ...t.label, margin: "0 0 12px" }}>Renews</p><p style={{ ...t.metric, margin: 0 }}>{paidEntitled && subscription.renewsAt ? new Date(subscription.renewsAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "Never"}</p></Card>
            </div>
          </section>
          <section style={{ marginTop: 32 }}>
            <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
              <button type="button" onClick={() => router.push("/creator/workspace")} style={primary}>
                Open workspace
              </button>
              {!paidEntitled ? (
                <button type="button" onClick={() => router.push("/settings/billing?intent=creator")} style={ghost}>
                  Upgrade
                </button>
              ) : (
                <button type="button" onClick={() => void requestCheckout("GOLD")} style={ghost} disabled={busyPlan !== null}>
                  {busyPlan === "GOLD" ? "Starting…" : "Switch to Gold"}
                </button>
              )}
            </div>
            {consentPendingPlan && !checkoutGuardianConsent && (
              <div style={{ marginTop: 20 }}>
                <p style={{ ...t.small, marginBottom: 8, color: C.ink2 }}>
                  Guardian confirmation is required before upgrading to a paid plan.
                </p>
                <MinorConfirmation
                  value={checkoutGuardianConsent}
                  onChange={(v) => {
                    setCheckoutGuardianConsent(v);
                    if (v && consentPendingPlan) {
                      const plan = consentPendingPlan;
                      setConsentPendingPlan(null);
                      void startCheckout(plan);
                    }
                  }}
                  minor={isMinor}
                />
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}

function Landing({ onApply }: { onApply: () => void }) {
  return (
    <>
      <section>
        <h1 style={{ ...t.pageTitle, marginBottom: 20, maxWidth: 900 }}>Publish product videos people actually watch</h1>
        <p style={{ ...t.body, marginBottom: 36, maxWidth: 640 }}>
          Getnayi is a video-first shopping feed. Creators review products, earn from views, and keep full control of their
          content. It starts with a short application, not a payment.
        </p>
        <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
          <button type="button" onClick={onApply} style={primary}>
            Apply to become a creator
          </button>
        </div>
        <p style={{ ...t.small, marginTop: 20, color: C.ink3 }}>Free to apply. Plans appear only after approval.</p>
      </section>
      <section style={{ marginTop: 48 }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 24 }}>
          <Card><p style={{ ...t.sectionTitle, margin: "0 0 8px" }}>Apply</p><p style={{ ...t.small, margin: 0 }}>A short application about you and the content you want to make.</p></Card>
          <Card><p style={{ ...t.sectionTitle, margin: "0 0 8px" }}>Review</p><p style={{ ...t.small, margin: 0 }}>A human checks it. Approval is never automatic.</p></Card>
          <Card><p style={{ ...t.sectionTitle, margin: "0 0 8px" }}>Publish</p><p style={{ ...t.small, margin: 0 }}>Start free, upgrade when you are ready.</p></Card>
        </div>
      </section>
    </>
  );
}

function TierCard({
  name,
  price,
  period,
  features,
  cta,
  badge,
  busy,
  onCta,
}: {
  name: string;
  price: string;
  period: string;
  features: string[];
  cta: string;
  badge: string | null;
  busy: boolean;
  onCta: () => void;
}) {
  const highlighted = badge !== null;
  return (
    <Card tone={highlighted ? "highlight" : "default"} style={{ display: "flex", flexDirection: "column", gap: 20, minHeight: 320 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <p style={{ margin: 0, fontSize: 20, fontWeight: 700, color: C.ink }}>{name}</p>
        {badge && (
          <span style={{ padding: "5px 12px", borderRadius: R.full, background: C.accentSoft, color: C.accent, fontSize: 13, fontWeight: 650 }}>
            {badge}
          </span>
        )}
      </div>
      <p style={{ margin: 0 }}>
        <span style={{ fontSize: 40, fontWeight: 750, letterSpacing: "-0.02em", color: C.ink }}>{price}</span>
        <span style={{ ...t.small, color: C.ink3 }}>{period}</span>
      </p>
      <ul style={{ ...t.small, margin: 0, paddingLeft: 20, color: C.ink2, display: "grid", gap: 10 }}>
        {features.map((f) => (
          <li key={f}>{f}</li>
        ))}
      </ul>
      <button type="button" onClick={onCta} disabled={busy} style={highlighted ? primary : { ...ghost, marginTop: "auto" }}>
        {busy ? "Starting…" : cta}
      </button>
    </Card>
  );
}

interface CategoryOpt {
  id: string;
  name: string;
}

function ApplicationForm({ mode, onDone, onCancel, isMinor }: { mode: "create" | "resubmit"; onDone: () => void; onCancel: () => void; isMinor?: boolean }) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [guardianConsent, setGuardianConsent] = useState(false);
  const [categories, setCategories] = useState<CategoryOpt[]>([]);

  const [displayName, setDisplayName] = useState("");
  const [tagline, setTagline] = useState("");
  const [bio, setBio] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [instagramHandle, setInstagramHandle] = useState("");
  const [youtubeHandle, setYoutubeHandle] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [audienceSize, setAudienceSize] = useState("");
  const [contentLanguages, setContentLanguages] = useState<string[]>([]);
  const [contentFormats, setContentFormats] = useState<string[]>([]);
  const [publishFrequency, setPublishFrequency] = useState("");
  const [productExperience, setProductExperience] = useState("");
  const [motivation, setMotivation] = useState("");
  const [equipment, setEquipment] = useState("");

  const load = useCallback(async () => {
    const [catRes, appRes] = await Promise.all([
      fetch("/api/categories", { cache: "no-store" }),
      mode === "resubmit" ? fetch("/api/creator/application", { cache: "no-store" }) : Promise.resolve(null),
    ]);
    if (catRes.ok) {
      const j = await catRes.json().catch(() => ({}));
      setCategories(Array.isArray(j.categories) ? j.categories : []);
    }
    if (appRes?.ok) {
      const j = await appRes.json().catch(() => ({}));
      const a = j?.application;
      if (a) {
        setDisplayName(a.displayName ?? "");
        setTagline(a.tagline ?? "");
        setBio(a.bio ?? "");
        setCategoryId(a.categoryId ?? "");
        setInstagramHandle(a.instagramHandle ?? "");
        setYoutubeHandle(a.youtubeHandle ?? "");
        setWebsiteUrl(a.websiteUrl ?? "");
        setAudienceSize(a.audienceSize ?? "");
        setContentLanguages(Array.isArray(a.contentLanguages) ? a.contentLanguages : []);
        setContentFormats(Array.isArray(a.contentFormats) ? a.contentFormats : []);
        setPublishFrequency(a.publishFrequency ?? "");
        setProductExperience(a.productExperience ?? "");
        setMotivation(a.motivation ?? "");
        setEquipment(a.equipment ?? "");
      }
    }
  }, [mode]);

  useEffect(() => {
    void load();
  }, [load]);

  const toggle = (list: string[], set: (v: string[]) => void, value: string) =>
    set(list.includes(value) ? list.filter((x) => x !== value) : [...list, value]);

  async function submit() {
    setSubmitting(true);
    setError(null);
    const check = validateCreatorApplicationFields({
      displayName,
      tagline,
      bio,
      categoryId: categoryId || null,
      instagramHandle,
      youtubeHandle,
      websiteUrl,
      audienceSize: audienceSize || null,
      contentLanguages,
      contentFormats,
      publishFrequency: publishFrequency || null,
      productExperience,
      motivation,
      equipment,
    });
    if (!check.ok) {
      setError(check.error);
      setSubmitting(false);
      return;
    }
    try {
      const res = await fetch("/api/creator/application", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...check.value,
          ...(guardianConsent ? { guardianConsent: true } : {}),
        }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(apiErrorMessage(j?.error, "Could not submit your application."));
        setSubmitting(false);
        return;
      }
      onDone();
    } catch {
      setError("Network error. Please try again.");
      setSubmitting(false);
    }
  }

  const field = { width: "100%", padding: "12px 14px", borderRadius: R.rmd, border: `1px solid ${C.lineStrong}`, background: C.bg, color: C.ink, fontSize: 15 } as const;
  const label = { ...t.label, marginBottom: 8, display: "block" } as const;
  const chip = (active: boolean) => ({
    ...ghost,
    minHeight: 38,
    padding: "0 16px",
    fontSize: 14,
    background: active ? C.accentSoft : "transparent",
    borderColor: active ? C.accent : C.lineStrong,
    color: active ? C.accent : C.ink2,
  });

  return (
    <Card style={{ maxWidth: 980 }}>
      <h2 style={{ ...t.pageTitleSub, margin: "0 0 8px" }}>
        {mode === "create" ? "Apply to become a creator" : "Update your application"}
      </h2>
      <p style={{ ...t.small, margin: "0 0 28px", color: C.ink3 }}>
        A human reviews this. Plans appear only after approval.
      </p>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 24 }}>
        <div>
          <label style={label}>Display name *</label>
          <input style={field} value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={50} />
        </div>
        <div>
          <label style={label}>Tagline</label>
          <input style={field} value={tagline} onChange={(e) => setTagline(e.target.value)} maxLength={80} />
        </div>
        <div>
          <label style={label}>Category</label>
          <select style={field} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">Select a content category</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label style={label}>Bio</label>
          <textarea style={field} rows={3} value={bio} onChange={(e) => setBio(e.target.value)} maxLength={300} />
        </div>
        <div>
          <label style={label}>Instagram handle</label>
          <input style={field} value={instagramHandle} onChange={(e) => setInstagramHandle(e.target.value)} />
        </div>
        <div>
          <label style={label}>YouTube handle</label>
          <input style={field} value={youtubeHandle} onChange={(e) => setYoutubeHandle(e.target.value)} />
        </div>
        <div>
          <label style={label}>Website URL</label>
          <input style={field} value={websiteUrl} onChange={(e) => setWebsiteUrl(e.target.value)} />
        </div>
        <div>
          <label style={label}>Audience size</label>
          <select style={field} value={audienceSize} onChange={(e) => setAudienceSize(e.target.value)}>
            <option value="">Select audience size</option>
            {CREATOR_AUDIENCE_SIZES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>
        <div>
          <label style={label}>Publishing frequency</label>
          <select style={field} value={publishFrequency} onChange={(e) => setPublishFrequency(e.target.value)}>
            <option value="">Select frequency</option>
            {CREATOR_PUBLISH_FREQUENCIES.map((f) => (
              <option key={f} value={f}>{f}</option>
            ))}
          </select>
        </div>
        <div>
          <label style={label}>Content languages</label>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {CREATOR_LANGUAGES.map((l) => (
              <button key={l} type="button" onClick={() => toggle(contentLanguages, setContentLanguages, l)} style={chip(contentLanguages.includes(l))}>
                {l}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label style={label}>Content formats</label>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {CREATOR_CONTENT_FORMATS.map((f) => (
              <button key={f} type="button" onClick={() => toggle(contentFormats, setContentFormats, f)} style={chip(contentFormats.includes(f))}>
                {f.replace(/_/g, " ")}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label style={label}>Motivation</label>
          <textarea style={field} rows={3} value={motivation} onChange={(e) => setMotivation(e.target.value)} maxLength={500} />
        </div>
        <div>
          <label style={label}>Equipment</label>
          <input style={field} value={equipment} onChange={(e) => setEquipment(e.target.value)} maxLength={300} />
        </div>
        <div>
          <label style={label}>Product experience</label>
          <textarea style={field} rows={3} value={productExperience} onChange={(e) => setProductExperience(e.target.value)} maxLength={500} />
        </div>
      </div>

      {error && <p role="alert" style={{ ...t.small, marginTop: 20, color: C.error }}>{error}</p>}

      <MinorConfirmation value={guardianConsent} onChange={setGuardianConsent} minor={isMinor} />

      <div style={{ display: "flex", gap: 12, marginTop: 28, flexWrap: "wrap" }}>
        <button type="button" onClick={() => void submit()} disabled={submitting} style={primary}>
          {submitting ? "Submitting…" : mode === "create" ? "Submit application" : "Update application"}
        </button>
        <button type="button" onClick={onCancel} style={ghost}>
          Cancel
        </button>
      </div>
    </Card>
  );
}
