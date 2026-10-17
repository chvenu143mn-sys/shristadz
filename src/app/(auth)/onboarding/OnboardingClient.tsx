"use client";

import { useCallback, useRef, useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Eye, ShieldCheck, ShoppingBag, Sparkles, PlusCircle, Check, X } from "lucide-react";

import { VIDEO_CONTENT_TYPES } from "@/lib/constants";
import { colors } from "@/design-system";
import { USERNAME_MAX_LENGTH, USERNAME_MIN_LENGTH, USERNAME_PATTERN } from "@/lib/validate";
import { storageService } from "@/services/storage";
import { completeOnboarding, saveOnboardingIntent, saveOnboardingStep } from "@/lib/supabase/flow-actions";
import { trackEvent } from "@/services/analytics";
import { useDebouncedValue } from "@/hooks";
import type { OnboardingStep } from "@/lib/flow/state";

const slides = [
  {
    icon: ShoppingBag,
    title: "From video to product in one tap",
    body: "Tap a product to open the seller's site. Discovery to checkout in under 30 seconds.",
  },
  {
    icon: Eye,
    title: "See it before you buy it",
    body: "Watch real reviews, demos, and tutorials from creators who actually use the products.",
  },
  {
    icon: ShieldCheck,
    title: "Trust, not pressure",
    body: "No carts, no upsells. Getnayi connects you to the brand. You decide where to buy.",
  },
];

const SLIDES_COUNT = slides.length;
// Step indices: 0-2 = welcome slides, 3 = content prefs, 4 = username, 5 = creator-intent
const PREFStep = SLIDES_COUNT;
const USERNAME_STEP = PREFStep + 1;
const CREATOR_STEP = USERNAME_STEP + 1;

const STEP_IDS: OnboardingStep[] = [
  "welcome",
  "welcome",
  "welcome",
  "interests",
  "username",
  "creator-intent",
];

const PATH_OPTIONS: { path: "user" | "creator" | "brand"; title: string; body: string }[] = [
  { path: "user", title: "Shop & Discover", body: "Find products, videos and deals." },
  { path: "creator", title: "Create", body: "Share product videos and build your creator profile." },
  { path: "brand", title: "For Brands", body: "Promote products and publish offers/deals." },
];

function stepIndexFor(step: OnboardingStep): number {
  const idx = STEP_IDS.indexOf(step);
  return idx < 0 ? 0 : idx;
}

function ChipToggle({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={active ? "au-chip au-chip--active" : "au-chip"}
    >
      {label}
    </button>
  );
}

export default function OnboardingClient({
  resumeStep,
  role,
  currentUsername,
}: {
  resumeStep: OnboardingStep;
  role: string;
  currentUsername?: string | null;
}) {
  const [step, setStep] = useState(() => stepIndexFor(resumeStep));
  const [contentPrefs, setContentPrefs] = useState<string[]>([]);
  const [username, setUsername] = useState(currentUsername ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  const persisted = useRef<Set<OnboardingStep>>(new Set());
  const checkSeq = useRef(0);
  const savingRef = useRef(false);

  const debouncedUsername = useDebouncedValue(username.trim(), 300);
  const [usernameCheck, setUsernameCheck] = useState<{
    checking: boolean;
    available: boolean | null;
    message: string;
    taken: boolean;
  }>({ checking: false, available: null, message: "", taken: false });

  useEffect(() => {
    if (debouncedUsername.length === 0) {
      setUsernameCheck({ checking: false, available: null, message: "", taken: false });
      return;
    }

    if (debouncedUsername.length < USERNAME_MIN_LENGTH) {
      setUsernameCheck({ checking: false, available: false, message: `At least ${USERNAME_MIN_LENGTH} characters.`, taken: false });
      return;
    }

    if (debouncedUsername.length > USERNAME_MAX_LENGTH) {
      setUsernameCheck({ checking: false, available: false, message: `Up to ${USERNAME_MAX_LENGTH} characters.`, taken: false });
      return;
    }

    if (!USERNAME_PATTERN.test(debouncedUsername)) {
      setUsernameCheck({ checking: false, available: false, message: "Lowercase, numbers, underscores only.", taken: false });
      return;
    }

    setUsernameCheck({ checking: true, available: null, message: "", taken: false });
    const seq = ++checkSeq.current;
    const controller = new AbortController();
    fetch(`/api/username/availability?username=${encodeURIComponent(debouncedUsername)}`, {
      signal: controller.signal,
    })
      .then((r) => r.json())
      .then((d) => {
        // Only the newest check may write: a slow earlier response (e.g. the
        // prefilled handle) must not overwrite the result for what is now in
        // the field — that is how "Available!" ended up showing for "admin".
        if (seq !== checkSeq.current) return;
        setUsernameCheck({
          checking: false,
          available: d.available ?? false,
          message: d.reason ?? (d.available ? "Available!" : "Already taken"),
          taken: d.available === false,
        });
      })
      .catch((err) => {
        if (seq !== checkSeq.current || err?.name === "AbortError") return;
        setUsernameCheck({ checking: false, available: false, message: "Unable to check.", taken: false });
      });
    return () => controller.abort();
  }, [debouncedUsername]);

  const checkpoint = useCallback((id: OnboardingStep) => {
    if (persisted.current.has(id)) return;
    persisted.current.add(id);
    void saveOnboardingStep(id);
  }, []);

  const finish = async (redirectTo?: string) => {
    if (saving) return;
    setSaving(true);
    setError(null);

    const result = await completeOnboarding(
      undefined,
      username || undefined,
      contentPrefs.length > 0 ? contentPrefs : undefined,
    );
    setSaving(false);

    if (!result.ok) {
      savingRef.current = false;
      setError(result.error ?? "We couldn't save your preferences.");
      return;
    }
    trackEvent({
      name: "onboarding_completed",
      properties: { choseUsername: Boolean(username), choseInterests: contentPrefs.length > 0 },
    });
    router.replace(redirectTo ?? result.destination ?? "/feed");
    router.refresh();
  };

  const next = () => {
    if (step < SLIDES_COUNT - 1) {
      setStep(step + 1);
      return;
    }
    if (step === SLIDES_COUNT - 1) {
      setStep(SLIDES_COUNT);
      return;
    }
    if (step === PREFStep) {
      checkpoint("interests");
      setStep(USERNAME_STEP);
      return;
    }
    if (step === USERNAME_STEP) {
      if (!username || !usernameCheck.available) {
        return;
      }
      checkpoint("username");
      setStep(CREATOR_STEP);
      return;
    }
    void finish();
  };

  const skip = () => {
    if (step === USERNAME_STEP) {
      if (!usernameCheck.available) return;
    }
    void finish("/feed");
  };

  const back = () => {
    setStep((s) => Math.max(0, s - 1));
  };

  const choosePath = async (path: "user" | "creator" | "brand") => {
    if (saving) return;
    if (savingRef.current) return;
    savingRef.current = true;
    const intent = path === "creator" ? "CREATOR" : path === "brand" ? "BRAND" : null;
    try {
      await saveOnboardingIntent(intent);
    } catch (err) {
      console.error("[flow] saveOnboardingIntent failed:", err instanceof Error ? err.message : String(err));
    }
    trackEvent({ name: "path_choice", properties: { path } });
    await finish(
      path === "creator"
        ? "/settings/billing?intent=creator"
        : path === "brand"
          ? "/brand/application"
          : "/feed",
    );
    savingRef.current = false;
  };

  const togglePref = (id: string) => {
    setContentPrefs((p) =>
      p.includes(id) ? p.filter((c) => c !== id) : [...p, id].slice(0, 5),
    );
  };

  const isContentPref = step >= SLIDES_COUNT && step < USERNAME_STEP;
  const isUsername = step === USERNAME_STEP;
  const isCreator = step === CREATOR_STEP;
  const isWelcome = step < SLIDES_COUNT;
  const slide = isWelcome ? slides[step] : null;

  const totalSteps = CREATOR_STEP + 1;

  return (
    <main className="au-onboardingMain">
      <div className="au-onboardingTopbar">
        {step > 0 ? (
          <button type="button" onClick={back} className="au-onboardingBack" disabled={saving}>
            Back
          </button>
        ) : (
          <span className="au-onboardingTopbarSpacer" aria-hidden="true" />
        )}
        <button type="button" onClick={skip} className="au-skipBtn" disabled={saving}>
          Skip
        </button>
      </div>

      <div className="au-onboardingBody">
        <div className="au-onboardingHero">
        {isWelcome ? (
          <div key={step}>
            <div className="au-onboardingIcon">
              {slide && <slide.icon size={24} strokeWidth={1.75} />}
            </div>
            <h1 className="au-onboardingTitle">{slide?.title}</h1>
            <p className="au-onboardingBodyText">{slide?.body}</p>
          </div>
        ) : isContentPref ? (
          <div key="prefs">
            <div className="au-onboardingIcon">
              <Sparkles size={24} strokeWidth={1.75} />
            </div>
            <h1 className="au-onboardingTitle">What kind of content do you want to see?</h1>
            <p className="au-onboardingBodyText">
              We&apos;ll show you more videos like these. Tap to select — you can change this anytime.
            </p>

            <div className="au-onboardingSection">
              <p className="au-onboardingLabel">Content types (up to 5)</p>
              <div className="au-chipRow">
                {VIDEO_CONTENT_TYPES.map((c) => (
                  <ChipToggle
                    key={c.id}
                    label={c.label}
                    active={contentPrefs.includes(c.id)}
                    onClick={() => togglePref(c.id)}
                  />
                ))}
              </div>
            </div>
          </div>
        ) : isUsername ? (
          <div key="username">
            <div className="au-onboardingIcon">
              <PlusCircle size={24} strokeWidth={1.75} />
            </div>
            <h1 className="au-onboardingTitle">Pick a username</h1>
            <p className="au-onboardingBodyText">
              This will be your handle — @username. You can change it later in settings.
            </p>

            <div className="au-onboardingSection">
              <div className="au-field">
                <label className="au-label">Username</label>
                <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
                  <span style={{ position: "absolute", left: 12, fontSize: 16, opacity: 0.5 }}>@</span>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value.toLowerCase())}
                    placeholder="e.g. yourname"
                    maxLength={USERNAME_MAX_LENGTH}
                    minLength={USERNAME_MIN_LENGTH}
                    className="au-input"
                    style={{ paddingLeft: 36 }}
                    aria-label="Username"
                  />
                  {debouncedUsername.length > 0 && !usernameCheck.checking && usernameCheck.available !== null && (
                    <span
                      style={{
                        position: "absolute",
                        right: 12,
                        color: usernameCheck.available ? colors.success : colors.error,
                      }}
                    >
                      {usernameCheck.available ? <Check size={16} /> : <X size={16} />}
                    </span>
                  )}
                </div>
                <div
                  className="au-hint"
                  role={usernameCheck.taken ? "alert" : undefined}
                  style={usernameCheck.taken ? { color: colors.error } : undefined}
                >
                  {usernameCheck.message ||
                    `${USERNAME_MIN_LENGTH}-${USERNAME_MAX_LENGTH} characters, lowercase letters, numbers, and underscores.`}
                </div>
              </div>
            </div>
          </div>
        ) : isCreator ? (
          <div key="path">
            <div className="au-onboardingIcon">
              <Sparkles size={24} strokeWidth={1.75} />
            </div>
            <h1 className="au-onboardingTitle">How will you use Getnayi?</h1>
            <div className="au-onboardingSection" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {PATH_OPTIONS.map((option) => (
                <button
                  key={option.path}
                  type="button"
                  onClick={() => void choosePath(option.path)}
                  disabled={saving}
                  className="au-btn au-btn--ghost"
                  style={{
                    height: "auto",
                    minHeight: 44,
                    padding: "12px 16px",
                    flexDirection: "column",
                    alignItems: "flex-start",
                    justifyContent: "center",
                    gap: 4,
                    whiteSpace: "normal",
                    textAlign: "left",
                    lineHeight: 1.45,
                  }}
                >
                  <span style={{ fontSize: 15, fontWeight: 600, color: "var(--au-ink)" }}>{option.title}</span>
                  <span className="au-onboardingBodyText" style={{ marginTop: 0, fontSize: 13 }}>
                    {option.body}
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div />
        )}
        </div>

        <div className="au-onboardingFooter">
          {error ? (
            <p className="au-error" role="alert">
              {error}
            </p>
          ) : null}
          <div className="au-dots" role="status" aria-label={`Step ${step + 1} of ${totalSteps}`}>
            {Array.from({ length: totalSteps }).map((_, i) => (
              <span key={i} className={i === step ? "au-dot au-dot--active" : "au-dot"} />
            ))}
          </div>
          <p className="au-onboardingStep">
            Step {step + 1} of {totalSteps}
          </p>
          {isCreator ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <button
                type="button"
                onClick={() => void choosePath("user")}
                disabled={saving}
                className="au-btn au-btn--primary"
              >
                {saving ? "Saving..." : "Continue as User"}
              </button>
              <button
                type="button"
                onClick={() => void choosePath("creator")}
                disabled={saving}
                className="au-btn au-btn--ghost"
              >
                Become a Creator
              </button>
              <button
                type="button"
                onClick={() => void choosePath("brand")}
                disabled={saving}
                className="au-btn au-btn--ghost"
              >
                Become a Brand
              </button>
              <p className="au-onboardingStep">You can change this later in Settings.</p>
            </div>
          ) : (
            <button
              type="button"
              onClick={next}
              disabled={saving || (isUsername && (!username || !usernameCheck.available))}
              className="au-btn au-btn--primary"
            >
              {saving ? "Saving..." : isUsername ? "Continue" : "Next"}
            </button>
          )}
        </div>
      </div>
    </main>
  );
}
