"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Check, AlertCircle } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { AuthShell } from "@/components/auth/AuthShell";
import { PlanId, Subscription, Entitlements, planEntitlements } from "@/lib/entitlements/types";
import { featuresFor, STANDARD_PRICE_PAISE, rupees } from "@/lib/plan-presentation";
import "@/features/auth/auth.css";

type BecomeCreatorClientProps = {
  subscription: Subscription;
  entitlements: Entitlements;
  quota: { used: number; limit: number; remaining: number };
};

type Phase = "plan" | "form" | "submitted";

type Category = { id: string; name: string };

export default function BecomeCreatorClient({
  subscription,
  entitlements,
  quota,
}: BecomeCreatorClientProps) {
  const router = useRouter();
  const { toast } = useToast();

  const [phase, setPhase] = useState<Phase>("plan");
  const [selectedPlan, setSelectedPlan] = useState<PlanId>("PRO");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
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
            } else if (json.application.status === "REJECTED") {
              setPhase("form");
            }
          }
        }
      } catch (e) {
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
      } catch (e) {
        // silent
      }
    }

    void loadApplication();
    void loadCategories();
  }, []);

  const handlePlanSelect = (plan: PlanId) => {
    setSelectedPlan(plan);
    setError(null);

    if (plan === "FREE") {
      setPhase("form");
      return;
    }

    if (subscription.plan === plan && subscription.status === "ACTIVE") {
      setPhase("form");
      return;
    }

    window.location.href = "/settings/billing";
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
      toast("Your creator application is under review.");
    } catch (e) {
      setError("Network error. Please try again.");
      setSubmitting(false);
    }
  };

  const planOffers = [
    {
      id: "FREE" as PlanId,
      name: "Free",
      tagline: "Start sharing right away",
      price: "Free",
      features: featuresFor(planEntitlements("FREE")),
      recommended: false,
      applied: subscription.plan === "FREE",
      active: subscription.plan === "FREE",
    },
    {
      id: "PRO" as PlanId,
      name: "Creator Pro",
      tagline: "Best for active creators",
      price:
        subscription.plan === "PRO" && subscription.status === "ACTIVE"
          ? "Active"
          : rupees(STANDARD_PRICE_PAISE.PRO ?? 0),
      features: featuresFor(planEntitlements("PRO")),
      recommended: true,
      applied: subscription.plan === "PRO",
      active: subscription.plan === "PRO" && subscription.status === "ACTIVE",
    },
  ];

  if (phase === "submitted") {
    return (
      <AuthShell
        title="Application submitted"
        subhead={
          existingApplication?.status === "APPROVED"
            ? "Your creator account is active. You can now upload and manage your content."
            : "We've received your application. You'll get an email when it's reviewed - usually within 24 hours."
        }
      >
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", padding: "16px 0" }}>
          <div
            style={{
              width: 60,
              height: 60,
              borderRadius: "50%",
              background: "rgba(254,44,85,0.15)",
              color: "#FE2C55",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              marginBottom: 16,
            }}
          >
            <AlertCircle size={28} strokeWidth={2} />
          </div>
          <button
            type="button"
            onClick={() => router.push("/feed")}
            className="au-btn au-btn--primary"
            style={{ marginTop: 16, maxWidth: 200 }}
          >
            Go to feed
          </button>
        </div>
      </AuthShell>
    );
  }

  if (phase === "form") {
    return (
      <AuthShell
        title={existingApplication?.status === "REJECTED" ? "Update your application" : "Apply to be a creator"}
        subhead="Fill in your details so we can verify your account and get you publishing."
        showBack
        onBack={() => setPhase("plan")}
      >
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
                <option key={c.id} value={c.id}>{c.name}</option>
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
            {submitting ? "Submitting…" : existingApplication ? "Update application" : "Submit application"}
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
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Choose your plan"
      subhead={
        <>
          Current plan: <strong>{subscription.status === "ACTIVE" ? `${subscription.plan} (active)` : subscription.plan}</strong>.
          You have <strong>{quota.remaining}</strong> uploads left this month.
        </>
      }
    >
      <div style={{ width: "100%", marginTop: 8 }}>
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
                <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, display: "flex", alignItems: "center", gap: 8 }}>
                  {plan.name}
                  {plan.recommended && (
                    <span style={{ fontSize: 11, fontWeight: 600, padding: "2px 8px", borderRadius: 999, background: "rgba(255,106,0,0.15)", color: "var(--au-accent)" }}>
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
                <div key={f} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
                  <Check size={14} strokeWidth={2} style={{ color: "var(--au-accent)" }} />
                  <span style={{ color: "var(--au-ink-2)" }}>{f}</span>
                </div>
              ))}
            </div>

            {plan.active && (
              <div style={{ marginTop: 8, fontSize: 12, fontWeight: 600, color: "var(--au-accent)" }}>
                Currently active
              </div>
            )}
          </button>
        ))}
      </div>

      <div className="au-onboardingFooter">
        <button
          type="button"
          onClick={() => setPhase("form")}
          className="au-btn au-btn--primary"
        >
          Apply to be a creator
        </button>
        <button
          type="button"
          onClick={() => router.push("/settings/billing")}
          className="au-btn au-btn--ghost"
          style={{ marginTop: 8 }}
        >
          Change plan
        </button>
      </div>
    </AuthShell>
  );
}
