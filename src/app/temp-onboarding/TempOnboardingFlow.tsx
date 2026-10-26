"use client";

import React, { useState, useCallback, useMemo, useRef, useEffect } from "react";
import {
  ChevronLeft,
  Check,
  ArrowRight,
  Flame,
  Camera,
  X,
  Compass,
  Video,
  Store,
  Loader2,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { saveOnboardingStep } from "@/lib/supabase/flow-actions";
import { USERNAME_MIN_LENGTH, USERNAME_MAX_LENGTH, USERNAME_PATTERN } from "@/lib/validate";
import type {
  CategoryItem,
  CreatorHighlight,
  StepKey,
  TempOnboardingData,
  OnboardingRole,
} from "./types";
import "./temp-onboarding.css";

const STEP_ORDER: StepKey[] = ["interests", "identity", "intent", "ready"];

export default function TempOnboardingFlow({
  categories = [],
  creators = [],
  initialUsername = "",
  initialName = "",
  initialAvatarUrl = null,
  onComplete,
  isSubmitting = false,
  submitError = null,
  showPreviewBar = false,
}: {
  categories?: CategoryItem[];
  creators?: CreatorHighlight[];
  initialUsername?: string;
  initialName?: string;
  initialAvatarUrl?: string | null;
  onComplete?: (data: TempOnboardingData) => void;
  isSubmitting?: boolean;
  submitError?: string | null;
  showPreviewBar?: boolean;
}) {
  const [step, setStep] = useState<StepKey>("interests");
  const [avatarFit, setAvatarFit] = useState<"cover" | "contain">("cover");

  // Derive initial smart handle suggestion from signup Name or Username
  const suggestedHandle = useMemo(() => {
    if (initialUsername && initialUsername !== "alex" && !initialUsername.startsWith("user")) {
      return initialUsername.toLowerCase().replace(/[^a-z0-9_]/g, "");
    }
    if (initialName) {
      const cleanName = initialName.toLowerCase().trim().replace(/[^a-z0-9]/g, "_").replace(/_+/g, "_").slice(0, 20);
      if (cleanName.length >= 3) return cleanName;
    }
    return (initialUsername || "").toLowerCase().replace(/[^a-z0-9_]/g, "");
  }, [initialName, initialUsername]);

  const [data, setData] = useState<TempOnboardingData>(() => ({
    username: suggestedHandle,
    displayName: initialName || initialUsername || "Member",
    bio: "",
    avatarColor: "brand",
    avatarUrl: initialAvatarUrl || null,
    selectedCategories: [],
    intent: "user",
  }));

  // Real-time debounced username availability validation
  const [availability, setAvailability] = useState<{
    status: "idle" | "checking" | "available" | "taken" | "invalid";
    message: string;
  }>({ status: "idle", message: "" });

  useEffect(() => {
    const handle = data.username.trim().toLowerCase();
    if (!handle) {
      setAvailability({ status: "invalid", message: "Enter a unique handle" });
      return;
    }
    if (handle.length < USERNAME_MIN_LENGTH) {
      setAvailability({ status: "invalid", message: `Minimum ${USERNAME_MIN_LENGTH} characters` });
      return;
    }
    if (handle.length > USERNAME_MAX_LENGTH) {
      setAvailability({ status: "invalid", message: `Maximum ${USERNAME_MAX_LENGTH} characters` });
      return;
    }
    if (!USERNAME_PATTERN.test(handle)) {
      setAvailability({ status: "invalid", message: "Lowercase letters, numbers, and underscores only" });
      return;
    }

    setAvailability({ status: "checking", message: "Checking availability…" });
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/username/availability?username=${encodeURIComponent(handle)}`);
        const json = await res.json();
        if (json.available) {
          setAvailability({ status: "available", message: `@${handle} is available!` });
        } else {
          setAvailability({ status: "taken", message: json.reason || `@${handle} is already taken` });
        }
      } catch {
        setAvailability({ status: "idle", message: "Unable to verify handle" });
      }
    }, 320);

    return () => clearTimeout(timer);
  }, [data.username]);

  // Checkpoint step progress in Supabase
  useEffect(() => {
    const s =
      step === "interests"
        ? "interests"
        : step === "identity"
          ? "username"
          : "creator-intent";
    void saveOnboardingStep(s);
  }, [step]);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const currentIndex = STEP_ORDER.indexOf(step);
  const stepNumber = currentIndex >= 0 ? currentIndex + 1 : 1;

  const goNext = useCallback(() => {
    setStep((curr) => {
      const idx = STEP_ORDER.indexOf(curr);
      if (idx < STEP_ORDER.length - 1) {
        return STEP_ORDER[idx + 1];
      }
      return curr;
    });
  }, []);

  const goBack = useCallback(() => {
    setStep((curr) => {
      const idx = STEP_ORDER.indexOf(curr);
      if (idx > 0) {
        return STEP_ORDER[idx - 1];
      }
      return curr;
    });
  }, []);

  const handleSkip = useCallback(() => {
    setStep("ready");
  }, []);

  const toggleCategory = useCallback((slug: string) => {
    setData((prev) => {
      const exists = prev.selectedCategories.includes(slug);
      const updated = exists
        ? prev.selectedCategories.filter((s) => s !== slug)
        : [...prev.selectedCategories, slug];
      return { ...prev, selectedCategories: updated };
    });
  }, []);

  const handleAvatarUpload = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") {
          setData((prev) => ({ ...prev, avatarUrl: reader.result as string }));
        }
      };
      reader.readAsDataURL(file);
    }
  }, []);

  const handleRemoveAvatar = useCallback(() => {
    setData((prev) => ({ ...prev, avatarUrl: null }));
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }, []);

  const initialLetter = (data.displayName || data.username || "G").charAt(0).toUpperCase();
  const isInterestsReady = data.selectedCategories.length >= 1;
  const isHandleValid = availability.status === "available" && data.username.trim().length >= USERNAME_MIN_LENGTH;

  const roleTitle =
    data.intent === "creator"
      ? "Creator Showcase"
      : data.intent === "brand"
        ? "Brand Deals"
        : "Watch & Discover";

  const handleLaunch = () => {
    if (isSubmitting) return;
    if (onComplete) {
      onComplete(data);
    }
  };

  return (
    <div className="gn-phone-screen">
      <div className="gn-ambient-glow" />

      {/* Hidden File Input for Custom Avatar Upload */}
      <input
        type="file"
        ref={fileInputRef}
        accept="image/*"
        onChange={handleAvatarUpload}
        style={{ display: "none" }}
      />

      {/* ==================== TOP NAVIGATION BAR ==================== */}
      <header className="gn-nav-bar">
        {currentIndex > 0 ? (
          <button
            type="button"
            className="gn-nav-btn"
            onClick={goBack}
            aria-label="Go back"
          >
            <ChevronLeft size={22} strokeWidth={2.4} />
          </button>
        ) : (
          <div className="gn-nav-spacer" />
        )}

        {/* 4-Segment Progress Indicator */}
        <div
          className="gn-segmented-progress"
          role="progressbar"
          aria-label={`Step ${stepNumber} of 4`}
          aria-valuenow={stepNumber}
          aria-valuemin={1}
          aria-valuemax={4}
        >
          <div className={`gn-progress-segment ${stepNumber >= 1 ? "gn-progress-segment--active" : ""}`} />
          <div className={`gn-progress-segment ${stepNumber >= 2 ? "gn-progress-segment--active" : ""}`} />
          <div className={`gn-progress-segment ${stepNumber >= 3 ? "gn-progress-segment--active" : ""}`} />
          <div className={`gn-progress-segment ${stepNumber >= 4 ? "gn-progress-segment--active" : ""}`} />
        </div>

        {step === "interests" || step === "intent" ? (
          <button type="button" className="gn-skip-btn" onClick={handleSkip}>
            Skip
          </button>
        ) : (
          <div className="gn-nav-spacer" />
        )}
      </header>

      {/* ==================== SCROLLABLE SCREEN BODY ==================== */}
      <main className="gn-scroll-body">
        {/* STEP 1: INTERESTS / CATEGORIES SELECTION */}
        {step === "interests" && (
          <div>
            <div className="gn-title-group">
              <div className="gn-step-tag">Step 1 of 4 · Curate Feed</div>
              <h1 className="gn-title">What do you love?</h1>
              <p className="gn-subtitle">Pick 3 or more topics to personalize your video discovery feed.</p>
            </div>

            {/* Visual 2-Column Photo Category Grid */}
            <div
              className="gn-cat-photo-grid"
              role="group"
              aria-label="Select categories for your feed"
            >
              {categories.map((cat) => {
                const isSelected = data.selectedCategories.includes(cat.slug);
                return (
                  <button
                    key={cat.id || cat.slug}
                    type="button"
                    className={`gn-cat-photo-tile ${
                      isSelected ? "gn-cat-photo-tile--selected" : ""
                    }`}
                    style={{
                      backgroundImage: cat.imageUrl ? `url(${cat.imageUrl})` : undefined,
                    }}
                    onClick={() => toggleCategory(cat.slug)}
                    aria-pressed={isSelected}
                  >
                    <div className="gn-cat-photo-scrim" />
                    <div className="gn-cat-photo-top">
                      <div className="gn-cat-photo-check">
                        {isSelected ? <Check size={13} strokeWidth={3.5} /> : null}
                      </div>
                    </div>
                    <div className="gn-cat-photo-bottom">
                      <div className="gn-cat-photo-name">{cat.name}</div>
                      <div className="gn-cat-photo-desc">{cat.desc || "Curated discovery"}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* STEP 2: PROFILE & HANDLE CLAIM */}
        {step === "identity" && (
          <div className="gn-id-studio">
            <div className="gn-title-group">
              <div className="gn-step-tag">Step 2 of 4 · Claim Profile</div>
              <h1 className="gn-title">Set your handle</h1>
              <p className="gn-subtitle">Choose your unique @username for comments and your profile link.</p>
            </div>

            {/* Verified User Banner (Pre-filled from Signup) */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "12px 16px",
                borderRadius: 14,
                background: "rgba(255, 255, 255, 0.04)",
                border: "1px solid rgba(255, 255, 255, 0.08)",
                gap: 12,
              }}
            >
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: "rgba(255,255,255,0.45)", textTransform: "uppercase", letterSpacing: "0.06em" }}>
                  Signed in as
                </div>
                <div
                  style={{
                    fontSize: 15,
                    fontWeight: 700,
                    color: "#ffffff",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {data.displayName}
                </div>
              </div>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 4,
                  fontSize: 11.5,
                  fontWeight: 700,
                  color: "#34d399",
                  background: "rgba(52, 211, 153, 0.12)",
                  border: "1px solid rgba(52, 211, 153, 0.25)",
                  padding: "4px 8px",
                  borderRadius: 8,
                  flexShrink: 0,
                }}
              >
                <CheckCircle2 size={13} strokeWidth={2.5} />
                <span>Verified</span>
              </div>
            </div>

            {/* Clean Avatar Showcase with Photo Upload (No emojis, no rainbow swatches) */}
            <div className="gn-avatar-hero-container">
              <div
                className="gn-avatar-hero-ring"
                style={{
                  background: "linear-gradient(135deg, #e8491d 0%, #c93e17 100%)",
                  boxShadow: "0 0 24px rgba(232, 73, 29, 0.35)",
                }}
              >
                <div className="gn-avatar-hero-inner">
                  {data.avatarUrl ? (
                    <img
                      src={data.avatarUrl}
                      alt="Avatar"
                      className={`gn-avatar-hero-img ${
                        avatarFit === "contain" ? "gn-avatar-hero-img--contain" : ""
                      }`}
                    />
                  ) : (
                    <span className="gn-avatar-hero-initial">{initialLetter}</span>
                  )}
                </div>
              </div>

              {/* Avatar Photo Controls without emojis */}
              <div className="gn-avatar-hero-actions">
                <button
                  type="button"
                  className="gn-avatar-upload-btn"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Camera size={14} strokeWidth={2.4} />
                  <span>{data.avatarUrl ? "Change Photo" : "Upload Photo"}</span>
                </button>

                {data.avatarUrl && (
                  <>
                    <button
                      type="button"
                      className="gn-avatar-fit-toggle"
                      onClick={() => setAvatarFit(avatarFit === "cover" ? "contain" : "cover")}
                    >
                      {avatarFit === "cover" ? "Fill Mode" : "Fit Image"}
                    </button>
                    <button
                      type="button"
                      className="gn-avatar-remove-btn"
                      onClick={handleRemoveAvatar}
                    >
                      <X size={13} style={{ display: "inline", verticalAlign: "middle", marginRight: 2 }} />
                      Remove
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Unique Handle Input with Real-time Live Availability Check */}
            <div className="gn-input-wrapper">
              <label htmlFor="gn-handle" className="gn-input-label">
                Your Unique Handle
              </label>
              <div
                className="gn-input-bar"
                style={
                  availability.status === "available"
                    ? { borderColor: "#34d399", boxShadow: "0 0 0 2px rgba(52, 211, 153, 0.15)" }
                    : availability.status === "taken" || availability.status === "invalid"
                      ? { borderColor: "#ef4444", boxShadow: "0 0 0 2px rgba(239, 68, 68, 0.15)" }
                      : undefined
                }
              >
                <span className="gn-input-at-symbol">@</span>
                <input
                  id="gn-handle"
                  type="text"
                  className="gn-input-core"
                  placeholder="your_handle"
                  value={data.username}
                  maxLength={USERNAME_MAX_LENGTH}
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  onChange={(e) => {
                    const clean = e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "");
                    setData((prev) => ({
                      ...prev,
                      username: clean,
                    }));
                  }}
                />
              </div>

              {/* Status Feedback (Green for valid, Red for error, Neutral for typing) */}
              <div
                className={`gn-input-feedback ${
                  availability.status === "available"
                    ? "gn-input-feedback--valid"
                    : availability.status === "taken" || availability.status === "invalid"
                      ? "gn-input-feedback--error"
                      : "gn-input-feedback--muted"
                }`}
                style={{ overflow: "hidden", textOverflow: "ellipsis", wordBreak: "break-all" }}
              >
                {availability.status === "checking" && <Loader2 size={13} className="animate-spin" />}
                {availability.status === "available" && <Check size={14} strokeWidth={3} />}
                {(availability.status === "taken" || availability.status === "invalid") && (
                  <AlertCircle size={14} strokeWidth={2.4} />
                )}
                <span>{availability.message || "Letters, numbers, underscores (3–30 characters)"}</span>
              </div>
            </div>
          </div>
        )}

        {/* STEP 3: EXPERIENCE MODE (ROLE / INTENT) */}
        {step === "intent" && (
          <div>
            <div className="gn-title-group">
              <div className="gn-step-tag">Step 3 of 4 · Experience Mode</div>
              <h1 className="gn-title">How do you want to start?</h1>
              <p className="gn-subtitle">Pick your primary mode. You can unlock creator features anytime in Settings.</p>
            </div>

            <div className="gn-role-container" role="radiogroup" aria-label="Select your mode">
              <button
                type="button"
                className={`gn-minimal-role-card ${
                  data.intent === "user" ? "gn-minimal-role-card--active" : ""
                }`}
                onClick={() => setData((prev) => ({ ...prev, intent: "user" }))}
                role="radio"
                aria-checked={data.intent === "user"}
              >
                <div className="gn-role-custom-icon gn-role-custom-icon--shop">
                  <Compass size={22} strokeWidth={2.4} />
                </div>
                <div className="gn-minimal-text">
                  <div className="gn-minimal-title">Watch &amp; Discover</div>
                  <div className="gn-minimal-sub">Browse video reviews &amp; deal links</div>
                </div>
                <div className="gn-minimal-check">
                  {data.intent === "user" ? <Check size={12} strokeWidth={3.5} /> : null}
                </div>
              </button>

              <button
                type="button"
                className={`gn-minimal-role-card ${
                  data.intent === "creator" ? "gn-minimal-role-card--active" : ""
                }`}
                onClick={() => setData((prev) => ({ ...prev, intent: "creator" }))}
                role="radio"
                aria-checked={data.intent === "creator"}
              >
                <div className="gn-role-custom-icon gn-role-custom-icon--creator">
                  <Video size={22} strokeWidth={2.4} />
                </div>
                <div className="gn-minimal-text">
                  <div className="gn-minimal-title">Creator Showcase</div>
                  <div className="gn-minimal-sub">Post reviews with affiliate links</div>
                </div>
                <div className="gn-minimal-check">
                  {data.intent === "creator" ? <Check size={12} strokeWidth={3.5} /> : null}
                </div>
              </button>

              <button
                type="button"
                className={`gn-minimal-role-card ${
                  data.intent === "brand" ? "gn-minimal-role-card--active" : ""
                }`}
                onClick={() => setData((prev) => ({ ...prev, intent: "brand" }))}
                role="radio"
                aria-checked={data.intent === "brand"}
              >
                <div className="gn-role-custom-icon gn-role-custom-icon--brand">
                  <Store size={22} strokeWidth={2.4} />
                </div>
                <div className="gn-minimal-text">
                  <div className="gn-minimal-title">Brand Deals</div>
                  <div className="gn-minimal-sub">Book display slots on Deals page</div>
                </div>
                <div className="gn-minimal-check">
                  {data.intent === "brand" ? <Check size={12} strokeWidth={3.5} /> : null}
                </div>
              </button>
            </div>
          </div>
        )}

        {/* STEP 4: READY / SUMMARY & LAUNCH */}
        {step === "ready" && (
          <div className="gn-pass-container">
            <div className="gn-celebrate-header">
              <div
                className="gn-celebrate-badge"
                style={{
                  background: "rgba(232, 73, 29, 0.16)",
                  border: "1.5px solid rgba(232, 73, 29, 0.4)",
                  color: "#e8491d",
                }}
              >
                <Check size={26} strokeWidth={3} />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <h1
                  className="gn-title"
                  style={{
                    fontSize: 22,
                    margin: 0,
                    wordBreak: "break-word",
                    overflowWrap: "anywhere",
                  }}
                >
                  You&apos;re All Set, @{data.username}!
                </h1>
                <p className="gn-subtitle" style={{ fontSize: 13 }}>
                  Your profile is configured and ready to explore.
                </p>
              </div>
            </div>

            {/* Apple Wallet Style Discovery Pass */}
            <div className="gn-digital-pass">
              <div className="gn-pass-top">
                <span className="gn-pass-brand-label">Getnayi Member Pass</span>
                <span className="gn-pass-id-chip">#GN-2026</span>
              </div>

              <div className="gn-pass-user-strip" style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
                <div
                  className="gn-pass-avatar"
                  style={{
                    background: data.avatarUrl ? "transparent" : "linear-gradient(135deg, #e8491d 0%, #c93e17 100%)",
                    boxShadow: "0 0 16px rgba(232, 73, 29, 0.35)",
                    flexShrink: 0,
                  }}
                >
                  {data.avatarUrl ? (
                    <img src={data.avatarUrl} alt="Avatar" />
                  ) : (
                    initialLetter
                  )}
                </div>
                <div className="gn-pass-user-info" style={{ flex: 1, minWidth: 0, overflow: "hidden" }}>
                  <div
                    className="gn-pass-fullname"
                    style={{
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                      maxWidth: "100%",
                    }}
                  >
                    {data.displayName || data.username}
                  </div>
                  <div
                    className="gn-pass-handle"
                    style={{
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                      maxWidth: "100%",
                    }}
                  >
                    @{data.username}
                  </div>
                </div>
              </div>

              {/* Dynamic Selected Mode Summary Row with matching Icon (No Star icon!) */}
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "10px 14px",
                  borderRadius: 12,
                  background: "rgba(255, 255, 255, 0.04)",
                  border: "1px solid rgba(255, 255, 255, 0.08)",
                  marginTop: 10,
                }}
              >
                <span style={{ fontSize: 12, fontWeight: 700, color: "rgba(255,255,255,0.5)" }}>
                  Selected Mode
                </span>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13, fontWeight: 700, color: "#ffffff" }}>
                  {data.intent === "creator" ? (
                    <Video size={15} style={{ color: "#e8491d" }} />
                  ) : data.intent === "brand" ? (
                    <Store size={15} style={{ color: "#e8491d" }} />
                  ) : (
                    <Compass size={15} style={{ color: "#e8491d" }} />
                  )}
                  <span>{roleTitle}</span>
                </span>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* ==================== BOTTOM STICKY ACTION DOCK ==================== */}
      <footer className="gn-bottom-dock">
        {step === "interests" && (
          <button
            type="button"
            className="gn-btn-primary"
            onClick={goNext}
          >
            <span>
              {isInterestsReady
                ? `Continue (${data.selectedCategories.length} selected)`
                : "Continue to Profile"}
            </span>
            <ArrowRight size={18} strokeWidth={2.8} />
          </button>
        )}

        {step === "identity" && (
          <button
            type="button"
            className="gn-btn-primary"
            disabled={!isHandleValid}
            style={!isHandleValid ? { opacity: 0.65, cursor: "not-allowed" } : undefined}
            onClick={goNext}
          >
            <span>Continue to Mode</span>
            <ArrowRight size={18} strokeWidth={2.8} />
          </button>
        )}

        {step === "intent" && (
          <button
            type="button"
            className="gn-btn-primary"
            onClick={goNext}
          >
            <span>Continue to Summary</span>
            <ArrowRight size={18} strokeWidth={2.8} />
          </button>
        )}

        {step === "ready" && (
          <>
            {submitError && (
              <div
                style={{
                  padding: "10px 14px",
                  borderRadius: 10,
                  background: "rgba(239, 68, 68, 0.15)",
                  border: "1px solid rgba(239, 68, 68, 0.35)",
                  color: "#fca5a5",
                  fontSize: 12.5,
                  fontWeight: 600,
                  marginBottom: 10,
                  textAlign: "center",
                }}
              >
                {submitError}
              </div>
            )}

            <button
              type="button"
              className="gn-btn-primary"
              disabled={isSubmitting}
              style={isSubmitting ? { opacity: 0.8, cursor: "wait" } : undefined}
              onClick={handleLaunch}
            >
              {isSubmitting ? (
                <>
                  <Loader2 size={19} className="animate-spin" />
                  <span>Launching Getnayi…</span>
                </>
              ) : data.intent === "creator" ? (
                <>
                  <Video size={18} strokeWidth={2.4} />
                  <span>Continue to Creator Application</span>
                  <ArrowRight size={18} strokeWidth={2.8} />
                </>
              ) : data.intent === "brand" ? (
                <>
                  <Store size={18} strokeWidth={2.4} />
                  <span>Continue to Brand Application</span>
                  <ArrowRight size={18} strokeWidth={2.8} />
                </>
              ) : (
                <>
                  <Flame size={19} strokeWidth={2.6} />
                  <span>Launch Getnayi Feed</span>
                  <ArrowRight size={18} strokeWidth={2.8} />
                </>
              )}
            </button>
          </>
        )}
      </footer>
    </div>
  );
}
