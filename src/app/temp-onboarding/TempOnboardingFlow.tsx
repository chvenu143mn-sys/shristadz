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

const STEP_ORDER: StepKey[] = ["interests", "identity"];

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
    const s = step === "interests" ? "interests" : "username";
    void saveOnboardingStep(s);
  }, [step]);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const goNext = useCallback(() => {
    if (step === "interests") {
      setStep("identity");
    }
  }, [step]);

  const goBack = useCallback(() => {
    if (step === "identity") {
      setStep("interests");
    }
  }, [step]);

  const handleSkip = useCallback(() => {
    setStep("identity");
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

  const handleLaunch = () => {
    if (isSubmitting) return;
    if (availability.status === "checking" || availability.status === "taken" || availability.status === "invalid") {
      return;
    }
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
        {step === "identity" ? (
          <button
            type="button"
            className="gn-nav-btn"
            onClick={goBack}
            aria-label="Go back to interests"
          >
            <ChevronLeft size={22} strokeWidth={2.4} />
          </button>
        ) : (
          <div className="gn-nav-spacer" />
        )}

        {/* 2-Segment Progress Indicator */}
        <div
          className="gn-segmented-progress"
          role="progressbar"
          aria-label={step === "interests" ? "Step 1 of 2: Curate Feed" : "Step 2 of 2: Profile & Handle"}
          aria-valuenow={step === "interests" ? 1 : 2}
          aria-valuemin={1}
          aria-valuemax={2}
        >
          <div className="gn-progress-segment gn-progress-segment--active" />
          <div
            className={`gn-progress-segment ${
              step === "identity" ? "gn-progress-segment--active" : ""
            }`}
          />
        </div>

        {step === "interests" ? (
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
              <div className="gn-step-tag">Step 1 of 2 · Curate Feed</div>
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
              <div className="gn-step-tag">Step 2 of 2 · Claim Profile</div>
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

            {/* Clean Avatar Showcase with Photo Upload (No multi-color rainbow swatches) */}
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

              {/* Avatar Photo Controls */}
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
                      {avatarFit === "cover" ? "Zoom: Fill" : "Fit Image"}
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

            {/* Experience Mode Selector (Compact Pills) */}
            <div style={{ marginTop: 6 }}>
              <div className="gn-input-label" style={{ marginBottom: 8 }}>
                Experience Mode
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: 10,
                }}
                role="radiogroup"
                aria-label="Select your mode"
              >
                <button
                  type="button"
                  className={`gn-minimal-role-card ${
                    data.intent === "user" ? "gn-minimal-role-card--active" : ""
                  }`}
                  style={{ padding: "12px 14px" }}
                  onClick={() => setData((prev) => ({ ...prev, intent: "user" }))}
                  role="radio"
                  aria-checked={data.intent === "user"}
                >
                  <div className="gn-role-custom-icon gn-role-custom-icon--shop" style={{ width: 34, height: 34 }}>
                    <Compass size={18} strokeWidth={2.4} />
                  </div>
                  <div className="gn-minimal-text">
                    <div className="gn-minimal-title" style={{ fontSize: 13 }}>Watch &amp; Shop</div>
                    <div className="gn-minimal-sub" style={{ fontSize: 11 }}>Browse feeds</div>
                  </div>
                </button>

                <button
                  type="button"
                  className={`gn-minimal-role-card ${
                    data.intent === "creator" ? "gn-minimal-role-card--active" : ""
                  }`}
                  style={{ padding: "12px 14px" }}
                  onClick={() => setData((prev) => ({ ...prev, intent: "creator" }))}
                  role="radio"
                  aria-checked={data.intent === "creator"}
                >
                  <div className="gn-role-custom-icon gn-role-custom-icon--creator" style={{ width: 34, height: 34 }}>
                    <Video size={18} strokeWidth={2.4} />
                  </div>
                  <div className="gn-minimal-text">
                    <div className="gn-minimal-title" style={{ fontSize: 13 }}>Creator</div>
                    <div className="gn-minimal-sub" style={{ fontSize: 11 }}>Post reviews</div>
                  </div>
                </button>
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
              disabled={isSubmitting || !isHandleValid}
              style={
                isSubmitting || !isHandleValid
                  ? { opacity: 0.65, cursor: isSubmitting ? "wait" : "not-allowed" }
                  : undefined
              }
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
