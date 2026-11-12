"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronRight, Sparkles, Upload } from "lucide-react";
import { AuthShell } from "@/components/auth/AuthShell";
import { saveCreatorProfile } from "@/lib/supabase/flow-actions";

type Category = { id: string; name: string };

const STEPS = ["Profile", "Category", "Ready"] as const;

/**
 * Creator onboarding. Every step writes real state through
 * save_my_creator_profile(), which is auth-scoped and capability-gated
 * (CREATOR/ADMIN role, or BRAND with an approved creator application) — so
 * this screen cannot be used to grant creator access to a normal account.
 */
export default function CreatorSetupClient({
  categories,
  plan,
  planStatus,
}: {
  categories: Category[];
  role: string;
  plan: string;
  planStatus: string;
}) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [displayName, setDisplayName] = useState("");
  const [tagline, setTagline] = useState("");
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    if (!displayName.trim()) {
      setError("Enter the name viewers will see on your videos.");
      return;
    }
    setSaving(true);
    setError(null);
    const result = await saveCreatorProfile({
      displayName,
      tagline: tagline || null,
      categoryId,
      socialLinks: null,
    });
    setSaving(false);
    if (!result.ok) {
      setError(result.error ?? "We couldn't save your creator profile.");
      return;
    }
    setStep(2);
    router.refresh();
  };

  if (step === 2) {
    return (
      <AuthShell
        title="Your creator workspace is ready"
        subhead={
          <>
            Plan: <strong>{plan}</strong>
            {planStatus === "ACTIVE" ? " (active)" : ""}. Next: upload your first video.
          </>
        }
      >
        <div className="au-onboardingFooter">
          <button
            type="button"
            onClick={() => router.push("/creator/workspace")}
            className="au-btn au-btn--primary"
            style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}
          >
            <Upload size={16} strokeWidth={2} />
            Go to workspace
          </button>
          <button
            type="button"
            onClick={() => router.push("/upload")}
            className="au-btn au-btn--ghost"
            style={{ marginTop: 8 }}
          >
            Upload your first video
          </button>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title={step === 0 ? "Set up your creator profile" : "Pick your niche"}
      subhead={
        step === 0
          ? "This is what viewers see on your videos. You can change it later."
          : "We use this to recommend your videos to the right people."
      }
    >
      <div className="au-form">
        {step === 0 ? (
          <>
            <div className="au-field">
              <input
                type="text"
                className="au-fieldBox"
                placeholder="Display name"
                value={displayName}
                maxLength={60}
                onChange={(e) => {
                  setDisplayName(e.target.value);
                  if (error) setError(null);
                }}
              />
            </div>
            <div className="au-field">
              <input
                type="text"
                className="au-fieldBox"
                placeholder="Tagline (e.g. Beauty reviews & hauls)"
                value={tagline}
                maxLength={120}
                onChange={(e) => setTagline(e.target.value)}
              />
            </div>
          </>
        ) : (
          <div className="au-chipRow" style={{ flexWrap: "wrap", gap: 8 }}>
            {categories.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setCategoryId(categoryId === c.id ? null : c.id)}
                className={categoryId === c.id ? "au-chip au-chip--active" : "au-chip"}
              >
                {c.name}
              </button>
            ))}
            {categories.length === 0 ? (
              <p className="au-onboardingBodyText">No categories available yet  -  you can add one later.</p>
            ) : null}
          </div>
        )}

        {error ? (
          <p className="au-error" role="alert">
            {error}
          </p>
        ) : null}
      </div>

      <div className="au-onboardingFooter">
        <div className="au-dots" role="status" aria-label={`Step ${step + 1} of 3`}>
          {STEPS.map((s, i) => (
            <span key={s} className={i === step ? "au-dot au-dot--active" : "au-dot"} />
          ))}
        </div>
        <p className="au-onboardingStep">
          Step {step + 1} of 3 · {STEPS[step]}
        </p>
        {step === 0 ? (
          <button
            type="button"
            onClick={() => {
              if (!displayName.trim()) {
                setError("Enter the name viewers will see on your videos.");
                return;
              }
              setError(null);
              setStep(1);
            }}
            className="au-btn au-btn--primary"
            style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}
          >
            Continue
            <ChevronRight size={16} />
          </button>
        ) : (
          <button
            type="button"
            onClick={save}
            disabled={saving}
            className="au-btn au-btn--primary"
            style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}
          >
            {saving ? "Saving..." : "Finish setup"}
            {saving ? null : <Sparkles size={16} />}
          </button>
        )}
        {step === 1 ? (
          <button
            type="button"
            onClick={() => setStep(0)}
            className="au-btn au-btn--ghost"
            style={{ marginTop: 8 }}
          >
            Back
          </button>
        ) : null}
        <p className="au-onboardingStep" style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <Check size={14} strokeWidth={2} />
          Your progress saves when you finish
        </p>
      </div>
    </AuthShell>
  );
}
