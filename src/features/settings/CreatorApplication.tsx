"use client";

import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { useToast } from "@/lib/ui/Toast";
import type { PlanId, PlanStatus } from "@/lib/entitlements";
import {
  STATUS_LABELS,
  TIER_FOR,
  planDisplayName,
  type PlanOffer,
} from "@/lib/plan-presentation";
import { validateCreatorApplicationFields, CREATOR_AUDIENCE_SIZES, CREATOR_CONTENT_FORMATS, CREATOR_PUBLISH_FREQUENCIES, CREATOR_LANGUAGES } from "@/lib/applications";
import { MinorConfirmation } from "@/components/MinorConfirmation";

import "@/features/settings/billing.css";

type CategoryOpt = { id: string; name: string };

/** The creator-application row as GET /api/creator/application returns it. */
type ExistingApplication = {
  status?: string | null;
  displayName?: string | null;
  tagline?: string | null;
  bio?: string | null;
  categoryId?: string | null;
  instagramHandle?: string | null;
  youtubeHandle?: string | null;
  websiteUrl?: string | null;
  contentSampleUrl?: string | null;
  contentSampleType?: string | null;
  portfolioUrls?: string[] | null;
  audienceSize?: string | null;
  contentLanguages?: string[] | null;
  contentFormats?: string[] | null;
  publishFrequency?: string | null;
  productExperience?: string | null;
  motivation?: string | null;
  equipment?: string | null;
};
export function CreatorApplication({
  subscriptionPlan,
  subscriptionStatus,
  onSubmitted,
  onCheckout,
  plans,
  approved,
  isMinor,
}: {
  subscriptionPlan: string;
  subscriptionStatus: string;
  onSubmitted: () => void;
  onCheckout: (plan: PlanId) => void;
  plans: PlanOffer[];
  /**
   * Whether `gateBillingPurchase` would admit this account. The server refuses
   * the checkout either way (BUG-001), but an unapproved visitor must be sent
   * to the application rather than shown a payment that will be refused -  the
   * same page promises "you are never charged before then".
   */
  approved: boolean;
  /** Server-computed under-18 flag; renders the guardian confirmation checkbox. */
  isMinor?: boolean;
}) {
  const { toast } = useToast();
  type Phase = "plan" | "form" | "submitted" | "review";
  const [phase, setPhase] = useState<Phase>("plan");
  const [selectedPlan, setSelectedPlan] = useState<PlanId>(
    subscriptionPlan === "FREE" ? "PRO" : (subscriptionPlan as PlanId)
  );
  const [submitting, setSubmitting] = useState(false);
  const [guardianConsent, setGuardianConsent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [categories, setCategories] = useState<CategoryOpt[]>([]);
  const [existingApplication, setExistingApplication] = useState<ExistingApplication | null>(null);
  const [loadingApplication, setLoadingApplication] = useState(true);
  const [loadingCategories, setLoadingCategories] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const [displayName, setDisplayName] = useState("");
  const [tagline, setTagline] = useState("");
  const [bio, setBio] = useState("");
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [instagramHandle, setInstagramHandle] = useState("");
  const [youtubeHandle, setYoutubeHandle] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [contentSampleUrl, setContentSampleUrl] = useState("");
  const [contentSampleType, setContentSampleType] = useState<string | null>(null);
  const [audienceSize, setAudienceSize] = useState<string | null>(null);
  const [contentLanguages, setContentLanguages] = useState<string[]>([]);
  const [contentFormats, setContentFormats] = useState<string[]>([]);
  const [publishFrequency, setPublishFrequency] = useState<string | null>(null);
  const [productExperience, setProductExperience] = useState("");
  const [motivation, setMotivation] = useState("");
  const [equipment, setEquipment] = useState("");

  useEffect(() => {
    async function loadApplication() {
      try {
        const res = await fetch("/api/creator/application", { cache: "no-store" });
        if (res.ok) {
          const json = await res.json();
          if (json.application) {
            setExistingApplication(json.application);
            // Initialize local state from existing application
            setDisplayName(json.application.displayName ?? "");
            setTagline(json.application.tagline ?? "");
            setBio(json.application.bio ?? "");
            setCategoryId(json.application.categoryId ?? null);
            setInstagramHandle(json.application.instagramHandle ?? "");
            setYoutubeHandle(json.application.youtubeHandle ?? "");
            setWebsiteUrl(json.application.websiteUrl ?? "");
            setContentSampleUrl(json.application.contentSampleUrl ?? "");
            setContentSampleType(json.application.contentSampleType ?? null);
            setAudienceSize(json.application.audienceSize ?? null);
            setContentLanguages(Array.isArray(json.application.contentLanguages) ? json.application.contentLanguages : []);
            setContentFormats(Array.isArray(json.application.contentFormats) ? json.application.contentFormats : []);
            setPublishFrequency(json.application.publishFrequency ?? null);
            setProductExperience(json.application.productExperience ?? "");
            setMotivation(json.application.motivation ?? "");
            setEquipment(json.application.equipment ?? "");
            setPhase("plan");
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
              // on every reload). Do NOT call onSubmitted  -  the parent hides
              // this component once submitted is signalled.
              setPhase("review");
            }
          }
        } else if (res.status === 404) {
          // No existing application  -  that's expected for new users
          setExistingApplication(null);
        } else {
          setFetchError("Could not load your application. Please try again.");
        }
      } catch {
        setFetchError("Network error. Could not load your application.");
      } finally {
        setLoadingApplication(false);
      }
    }

    async function loadCategories() {
      setLoadingCategories(true);
      try {
        const res = await fetch("/api/categories", { cache: "no-store" });
        if (res.ok) {
          const json = await res.json();
          setCategories((prev) => {
            const next = json.categories ?? [];
            return JSON.stringify(prev) === JSON.stringify(next) ? prev : next;
          });
        } else {
          setFetchError("Could not load categories. Please try again.");
        }
      } catch {
        setFetchError("Network error. Could not load categories.");
      } finally {
        setLoadingCategories(false);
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
      // BUG-001: a paid card on the creator funnel used to bypass both the
      // application form and the approval gate, so an account with no
      // application at all could start a real Razorpay checkout here. The
      // server now refuses it too, but the visitor must be sent to the
      // application instead of meeting that refusal. Still in place, which is
      // what D5 bought us: no router.push off ?intent=creator.
      if (!approved) {
        setPhase("form");
        return;
      }
      onCheckout(plan);
      return;
    }

    setPhase("form");
  };

  const handleApply = async () => {
    const check = validateCreatorApplicationFields({
      displayName,
      tagline,
      bio,
      categoryId,
      instagramHandle,
      youtubeHandle,
      websiteUrl,
      contentSampleUrl,
      contentSampleType,
      portfolioUrls: [],
      audienceSize,
      contentLanguages,
      contentFormats,
      publishFrequency,
      productExperience,
      motivation,
      equipment,
    });
    if (!check.ok) {
      setError(check.error);
      return;
    }
    const v = check.value;

    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/creator/application", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName: v.displayName,
          tagline: v.tagline,
          bio: v.bio,
          categoryId: v.categoryId,
          instagramHandle: v.instagramHandle,
          youtubeHandle: v.youtubeHandle,
          websiteUrl: v.websiteUrl,
          contentSampleUrl: v.contentSampleUrl,
          contentSampleType: v.contentSampleType,
          audienceSize: v.audienceSize,
          contentLanguages: v.contentLanguages,
          contentFormats: v.contentFormats,
          publishFrequency: v.publishFrequency,
          ...(guardianConsent ? { guardianConsent: true } : {}),
          productExperience: v.productExperience,
          motivation: v.motivation,
          equipment: v.equipment,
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

  if (loadingApplication) {
    // Keep the section shell  -  id, heading and copy  -  during the fetch. The
    // #become-creator anchor is what settings links target, and a slow
    // /api/creator/application would otherwise leave the page with no
    // identifiable creator surface at all.
    return (
      <section className="sub-apply" id="become-creator" data-testid="become-creator">
        <div className="sub-applyHead">
          <div>
            <h2 className="sub-applyTitle">Become a creator</h2>
            <p className="sub-applySub">
              Choose a plan to unlock your creator workspace and start publishing product videos.
            </p>
          </div>
        </div>
        <p className="au-sub" role="status" style={{ marginTop: 0 }}>
          Loading your creator application…
        </p>
      </section>
    );
  }

  if (fetchError && !existingApplication) {
    return (
      <section className="st-rise st-rise--3" role="alert">
        <h2 className="au-title" style={{ margin: 0, marginBottom: 4 }}>
          Unable to load application
        </h2>
        <p className="au-sub" style={{ marginTop: 4, marginBottom: 16 }}>
          {fetchError}
        </p>
        <button
          type="button"
          onClick={() => {
            setFetchError(null);
            setLoadingApplication(true);
            void (async () => {
              try {
                const res = await fetch("/api/creator/application", { cache: "no-store" });
                if (res.ok) {
                  const json = await res.json();
                  if (json.application) {
                    setExistingApplication(json.application);
                  }
                } else if (res.status === 404) {
                  setExistingApplication(null);
                }
              } catch {
                setFetchError("Network error. Could not load your application.");
              } finally {
                setLoadingApplication(false);
              }
            })();
          }}
          className="au-btn au-btn--secondary"
        >
          Retry
        </button>
      </section>
    );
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
              value={displayName}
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
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              maxLength={80}
            />
          </div>

          <div className="au-field">
            <textarea
              className="au-fieldBox"
              placeholder="Bio"
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              rows={3}
              maxLength={300}
              style={{ resize: "vertical" }}
            />
          </div>

          <div className="au-field">
            <select
              className="au-fieldBox"
              value={categoryId || ""}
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
              value={instagramHandle}
              onChange={(e) => setInstagramHandle(e.target.value)}
            />
          </div>

          <div className="au-field">
            <input
              type="text"
              className="au-fieldBox"
              placeholder="YouTube handle"
              value={youtubeHandle}
              onChange={(e) => setYoutubeHandle(e.target.value)}
            />
          </div>

          <div className="au-field">
            <input
              type="url"
              className="au-fieldBox"
              placeholder="Website URL (optional)"
              value={websiteUrl}
              onChange={(e) => setWebsiteUrl(e.target.value)}
            />
          </div>

          <div className="au-field">
            <input
              type="url"
              className="au-fieldBox"
              placeholder="Content sample URL"
              value={contentSampleUrl}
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

          <div className="au-caption" style={{ marginTop: 4, marginBottom: 0 }}>
            Audience &amp; reach
          </div>

          <div className="au-field">
            <select
              className="au-fieldBox"
              value={audienceSize || ""}
              onChange={(e) => setAudienceSize(e.target.value || null)}
            >
              <option value="">Audience size (optional)</option>
              {CREATOR_AUDIENCE_SIZES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>

          <div className="au-field">
            <span className="au-caption" style={{ marginBottom: 4 }}>Content languages (optional)</span>
            <div className="au-chipRow" style={{ flexWrap: "wrap", gap: 8 }}>
              {CREATOR_LANGUAGES.map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() =>
                    setContentLanguages((prev) =>
                      prev.includes(lang) ? prev.filter((l) => l !== lang) : [...prev, lang]
                    )
                  }
                  className={contentLanguages.includes(lang) ? "au-chip au-chip--active" : "au-chip"}
                >
                  {lang}
                </button>
              ))}
            </div>
          </div>

          <div className="au-field">
            <span className="au-caption" style={{ marginBottom: 4 }}>Content formats (optional)</span>
            <div className="au-chipRow" style={{ flexWrap: "wrap", gap: 8 }}>
              {CREATOR_CONTENT_FORMATS.map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() =>
                    setContentFormats((prev) =>
                      prev.includes(f) ? prev.filter((x) => x !== f) : [...prev, f]
                    )
                  }
                  className={contentFormats.includes(f) ? "au-chip au-chip--active" : "au-chip"}
                >
                  {f.replace(/_/g, " ")}
                </button>
              ))}
            </div>
          </div>

          <div className="au-field">
            <select
              className="au-fieldBox"
              value={publishFrequency || ""}
              onChange={(e) => setPublishFrequency(e.target.value || null)}
            >
              <option value="">Publishing frequency (optional)</option>
              {CREATOR_PUBLISH_FREQUENCIES.map((f) => (
                <option key={f} value={f}>{f}</option>
              ))}
            </select>
          </div>

          <div className="au-caption" style={{ marginTop: 4, marginBottom: 0 }}>
            Experience &amp; background
          </div>

          <div className="au-field">
            <textarea
              className="au-fieldBox"
              placeholder="Previous product-content experience (optional)"
              value={productExperience}
              onChange={(e) => setProductExperience(e.target.value)}
              rows={2}
              maxLength={500}
              style={{ resize: "vertical" }}
            />
          </div>

          <div className="au-field">
            <textarea
              className="au-fieldBox"
              placeholder="Why do you want to create on Getnayi? (optional)"
              value={motivation}
              onChange={(e) => setMotivation(e.target.value)}
              rows={2}
              maxLength={500}
              style={{ resize: "vertical" }}
            />
          </div>

          <div className="au-field">
            <input
              type="text"
              className="au-fieldBox"
              placeholder="Equipment you use (optional)"
              value={equipment}
              onChange={(e) => setEquipment(e.target.value)}
              maxLength={300}
            />
          </div>
        </div>

        <div className="au-onboardingFooter">
          <MinorConfirmation value={guardianConsent} onChange={setGuardianConsent} minor={isMinor} />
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

  // Plan selection phase  -  shown when the user is not yet a creator
  const planState = (id: PlanId) => ({
    applied: subscriptionPlan === id,
    active: subscriptionPlan === id && subscriptionStatus === "ACTIVE",
  });
  // Never resell a plan they already hold. FREE always renders: it is the entry
  // point that opens the application form, not a purchase.
  const planOffers = plans
    .filter((p) => p.id !== "ELITE")
    .filter(
      (p) =>
        p.id === "FREE" ||
        !(subscriptionPlan === p.id && subscriptionStatus === "ACTIVE")
    )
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
    <section className="sub-apply" id="become-creator" data-testid="become-creator">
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
            data-plan={plan.id}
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
            ) : plan.recommended ? (
              <span className="sub-applyCta">Continue with {plan.name}</span>
            ) : null}
          </button>
        ))}
      </div>
    </section>
  );
}