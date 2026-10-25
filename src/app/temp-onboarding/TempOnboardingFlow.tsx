"use client";

import React, { useState, useCallback, useMemo, useRef, useEffect } from "react";
import {
  ChevronLeft,
  Check,
  ArrowRight,
  Flame,
  Star,
  CheckCircle2,
  Camera,
  Play,
  X,
  Compass,
  Video,
  Store,
  Loader2,
  Sparkles,
  ShieldCheck,
} from "lucide-react";
import { saveOnboardingStep } from "@/lib/supabase/flow-actions";
import type {
  CategoryItem,
  CreatorHighlight,
  StepKey,
  TempOnboardingData,
  OnboardingRole,
} from "./types";
import "./temp-onboarding.css";

const STEP_ORDER: StepKey[] = ["welcome", "interests", "identity", "intent", "ready"];

const DEFAULT_CREATORS: CreatorHighlight[] = [
  {
    handle: "ananya_style",
    name: "Ananya Sharma",
    avatarUrl: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80",
    specialty: "Fashion & Fits",
    videoTitle: "Oversized Linen Shirt · ₹1,899",
    videoThumbnail: "https://images.unsplash.com/photo-1489987707025-afc232f7ea0f?w=600&auto=format&fit=crop&q=80",
  },
  {
    handle: "kabir_tech",
    name: "Kabir Sengupta",
    avatarUrl: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200&auto=format&fit=crop&q=80",
    specialty: "Tech & Audio",
    videoTitle: "Sony WH-1000XM5 ANC · 28% Off",
    videoThumbnail: "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=600&auto=format&fit=crop&q=80",
  },
  {
    handle: "priya_glow",
    name: "Priya Mukherjee",
    avatarUrl: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=200&auto=format&fit=crop&q=80",
    specialty: "Clean Skincare",
    videoTitle: "Peptide Glass Skin Serum · 4.9★",
    videoThumbnail: "https://images.unsplash.com/photo-1556228720-195a672e8a03?w=600&auto=format&fit=crop&q=80",
  },
];

const AVATAR_PALETTES = [
  { id: "flame", name: "Solar Flame", gradient: "linear-gradient(135deg, #ff5722 0%, #ff8a50 100%)", glow: "rgba(255, 87, 34, 0.45)" },
  { id: "violet", name: "Cyber Violet", gradient: "linear-gradient(135deg, #8b5cf6 0%, #ec4899 100%)", glow: "rgba(139, 92, 246, 0.45)" },
  { id: "cyan", name: "Hyper Cyan", gradient: "linear-gradient(135deg, #06b6d4 0%, #3b82f6 100%)", glow: "rgba(6, 182, 212, 0.45)" },
  { id: "emerald", name: "Emerald Mint", gradient: "linear-gradient(135deg, #10b981 0%, #059669 100%)", glow: "rgba(16, 185, 129, 0.45)" },
  { id: "amber", name: "Atomic Amber", gradient: "linear-gradient(135deg, #f59e0b 0%, #d97706 100%)", glow: "rgba(245, 158, 11, 0.45)" },
  { id: "obsidian", name: "Obsidian Onyx", gradient: "linear-gradient(135deg, #374151 0%, #111827 100%)", glow: "rgba(107, 114, 128, 0.35)" },
];

const INITIAL_DATA: TempOnboardingData = {
  username: "alex",
  displayName: "Alex",
  bio: "",
  avatarColor: "flame",
  avatarUrl: null,
  selectedCategories: [], // Strictly 0 preselected
  intent: "user",
};

export default function TempOnboardingFlow({
  categories = [],
  creators = [],
  initialUsername = "",
  onComplete,
  isSubmitting = false,
  submitError = null,
  showPreviewBar = false,
}: {
  categories?: CategoryItem[];
  creators?: CreatorHighlight[];
  initialUsername?: string;
  onComplete?: (data: TempOnboardingData) => void;
  isSubmitting?: boolean;
  submitError?: string | null;
  showPreviewBar?: boolean;
}) {
  const [step, setStep] = useState<StepKey>("welcome");
  const [activeCreatorIdx, setActiveCreatorIdx] = useState(0);
  const [avatarFit, setAvatarFit] = useState<"cover" | "contain">("cover");
  const [data, setData] = useState<TempOnboardingData>(() => ({
    ...INITIAL_DATA,
    username: initialUsername ? initialUsername.toLowerCase() : INITIAL_DATA.username,
    displayName: initialUsername || INITIAL_DATA.displayName,
  }));

  // Checkpoint step progress in Supabase
  useEffect(() => {
    const stepMap: Record<StepKey, "welcome" | "interests" | "username" | "creator-intent"> = {
      welcome: "welcome",
      interests: "interests",
      identity: "username",
      intent: "creator-intent",
      ready: "creator-intent",
    };
    const s = stepMap[step];
    if (s) {
      void saveOnboardingStep(s);
    }
  }, [step]);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const categoryNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    categories.forEach((c) => {
      map[c.slug] = c.name;
    });
    return map;
  }, [categories]);

  const currentIndex = STEP_ORDER.indexOf(step);
  const progressPct = Math.min(100, Math.max(8, (currentIndex / (STEP_ORDER.length - 1)) * 100));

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

  const handleReset = useCallback(() => {
    setData(INITIAL_DATA);
    setStep("welcome");
    setActiveCreatorIdx(0);
  }, []);

  const activePalette = AVATAR_PALETTES.find((p) => p.id === data.avatarColor) || AVATAR_PALETTES[0];
  const initialLetter = (data.displayName || data.username || "G").charAt(0).toUpperCase();
  const isInterestsReady = data.selectedCategories.length >= 3;
  const isHandleReady = data.username.trim().length >= 3;

  const effectiveCreators =
    creators && creators.length > 0 ? creators : DEFAULT_CREATORS;

  const currentCreator =
    effectiveCreators[activeCreatorIdx] || effectiveCreators[0] || DEFAULT_CREATORS[0];

  const questionStepIdx =
    step === "interests" ? 0 : step === "identity" ? 1 : step === "intent" ? 2 : -1;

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

      {/* ==================== TOP NAVIGATION (Steps 2-4 only) ==================== */}
      {step !== "welcome" && step !== "ready" && (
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

          {/* 3-Segment Sleek Progress Indicator (Interests, Profile, Intent) */}
          <div
            className="gn-segmented-progress"
            role="progressbar"
            aria-label={`Step ${questionStepIdx + 1} of 3`}
            aria-valuenow={questionStepIdx + 1}
            aria-valuemin={1}
            aria-valuemax={3}
          >
            <div
              className={`gn-progress-segment ${
                questionStepIdx >= 0 ? "gn-progress-segment--active" : ""
              }`}
            />
            <div
              className={`gn-progress-segment ${
                questionStepIdx >= 1 ? "gn-progress-segment--active" : ""
              }`}
            />
            <div
              className={`gn-progress-segment ${
                questionStepIdx >= 2 ? "gn-progress-segment--active" : ""
              }`}
            />
          </div>

          {step === "interests" || step === "intent" ? (
            <button type="button" className="gn-skip-btn" onClick={handleSkip}>
              Skip
            </button>
          ) : (
            <div className="gn-nav-spacer" />
          )}
        </header>
      )}

      {/* ==================== SCREEN BODY ==================== */}
      <main className="gn-scroll-body">
        {/* STEP 1: WELCOME SCREEN (LUXURY DISCOVERY STAGE) */}
        {step === "welcome" && (
          <div className="gn-welcome-hero-wrap">
            {/* Top Brand Identity Row */}
            <div className="gn-welcome-brand-row">
              <div className="gn-welcome-brand-left">
                <div className="gn-welcome-mark-badge" aria-hidden="true">
                  <img
                    src="/brand/getnayi-mark.svg"
                    alt=""
                    width={22}
                    height={22}
                    className="gn-welcome-mark-img"
                  />
                </div>
                <img
                  src="/brand/getnayi-wordmark-tight.svg"
                  alt="Getnayi"
                  width={104}
                  height={22}
                  className="gn-welcome-wordmark"
                />
              </div>
              <div className="gn-welcome-live-pill">
                <span className="gn-welcome-live-dot" />
                <span>Live Discovery</span>
              </div>
            </div>

            {/* High-Impact Headline */}
            <div className="gn-welcome-hero-header">
              <div className="gn-welcome-kicker">
                <Sparkles size={12} className="gn-welcome-sparkle" />
                <span>Creator-First Commerce</span>
              </div>
              <h1 className="gn-welcome-hero-title">
                Real Creator Reviews.
                <span className="gn-welcome-hero-gradient"> Discover What&apos;s Worth It.</span>
              </h1>
              <p className="gn-welcome-hero-subtitle">
                Watch authentic recommendations with direct 1-tap store links. Zero ad clutter.
              </p>
            </div>

            {/* Immersive Vertical Video Reel Stage */}
            <div
              className="gn-welcome-stage"
              style={{
                backgroundImage: `url(${
                  currentCreator.videoThumbnail ||
                  "https://images.unsplash.com/photo-1489987707025-afc232f7ea0f?w=600&auto=format&fit=crop&q=80"
                })`,
              }}
            >
              <div className="gn-welcome-stage-scrim" />

              {/* Stage Top Bar: Creator Info & Deal tag */}
              <div className="gn-welcome-stage-top">
                <div className="gn-welcome-creator-chip">
                  <div className="gn-welcome-creator-avatar">
                    {currentCreator.avatarUrl ? (
                      <img src={currentCreator.avatarUrl} alt={currentCreator.name} />
                    ) : (
                      <div className="gn-welcome-avatar-fallback">
                        {currentCreator.name.charAt(0).toUpperCase()}
                      </div>
                    )}
                  </div>
                  <div className="gn-welcome-creator-meta">
                    <div className="gn-welcome-creator-name-row">
                      <span>{currentCreator.name}</span>
                      <CheckCircle2 size={13} strokeWidth={3} className="gn-welcome-verified-icon" />
                    </div>
                    <span className="gn-welcome-creator-handle">@{currentCreator.handle}</span>
                  </div>
                </div>

                <div className="gn-welcome-stage-pill">
                  <span>Reel Deal</span>
                </div>
              </div>

              {/* Pulsing Center Play Glyph */}
              <div className="gn-welcome-play-center" aria-hidden="true">
                <div className="gn-welcome-play-glow" />
                <div className="gn-welcome-play-btn">
                  <Play size={24} fill="#ffffff" strokeWidth={0} style={{ marginLeft: 3 }} />
                </div>
              </div>

              {/* Stage Bottom: Product & In-Video Store Link */}
              <div className="gn-welcome-stage-bottom">
                <div className="gn-welcome-deal-chip">
                  <span className="gn-welcome-deal-tag">Verified Drop</span>
                  <span className="gn-welcome-deal-title">
                    {currentCreator.videoTitle || "Authentic Product Review"}
                  </span>
                </div>
                <div className="gn-welcome-store-pill">
                  <span>↗ Store deal tagged in video</span>
                </div>
              </div>
            </div>

            {/* Interactive Creator Quick-Switcher */}
            {effectiveCreators.length > 1 && (
              <div className="gn-welcome-switcher" role="tablist" aria-label="Select preview reel">
                {effectiveCreators.map((c, i) => (
                  <button
                    key={c.handle}
                    type="button"
                    className={`gn-welcome-switch-item ${
                      activeCreatorIdx === i ? "gn-welcome-switch-item--active" : ""
                    }`}
                    onClick={() => setActiveCreatorIdx(i)}
                    role="tab"
                    aria-selected={activeCreatorIdx === i}
                  >
                    <div className="gn-welcome-switch-avatar">
                      {c.avatarUrl ? (
                        <img src={c.avatarUrl} alt={c.name} />
                      ) : (
                        <div className="gn-welcome-switch-avatar-fallback">
                          {c.name.charAt(0)}
                        </div>
                      )}
                    </div>
                    <div className="gn-welcome-switch-text">
                      <span className="gn-welcome-switch-name">{c.name.split(" ")[0]}</span>
                      <span className="gn-welcome-switch-topic">
                        {c.specialty?.split("&")[0]?.trim() || "Review"}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}

            {/* 3 Core Value Prop Pillars */}
            <div className="gn-welcome-pillars">
              <div className="gn-welcome-pillar-chip">
                <ShieldCheck size={13} className="gn-pillar-icon" />
                <span>Verified Creators</span>
              </div>
              <div className="gn-welcome-pillar-chip">
                <Store size={13} className="gn-pillar-icon" />
                <span>Direct Store Deals</span>
              </div>
              <div className="gn-welcome-pillar-chip">
                <Flame size={13} className="gn-pillar-icon" />
                <span>Zero Ad Clutter</span>
              </div>
            </div>
          </div>
        )}

        {/* STEP 2: CATEGORY SELECTION (REAL CATEGORY IMAGES) */}
        {step === "interests" && (
          <div>
            <div className="gn-title-group">
              <div className="gn-step-tag">Step 1 of 3 · Your Interests</div>
              <h1 className="gn-title">What are you into?</h1>
              <p className="gn-subtitle">Pick 3 or more topics to build your video discovery feed.</p>
            </div>

            <div className="gn-category-counter-bar">
              <div className={`gn-counter-pill ${isInterestsReady ? "gn-counter-pill--ready" : ""}`}>
                {isInterestsReady ? <Check size={13} strokeWidth={3} /> : null}
                <span>
                  {data.selectedCategories.length} of 3 picked
                  {isInterestsReady ? " · Feed Ready! ✨" : ""}
                </span>
              </div>
              <span style={{ fontSize: 11, color: "rgba(255,255,255,0.45)", fontWeight: 600 }}>
                Tap to select
              </span>
            </div>

            {/* Photo Card Category Grid using Real Admin Images */}
            <div className="gn-cat-photo-grid" role="group" aria-label="Select categories">
              {categories.map((cat) => {
                const isSelected = data.selectedCategories.includes(cat.slug);
                return (
                  <button
                    key={cat.slug}
                    type="button"
                    className={`gn-cat-photo-tile ${isSelected ? "gn-cat-photo-tile--selected" : ""}`}
                    onClick={() => toggleCategory(cat.slug)}
                    aria-pressed={isSelected}
                  >
                    {cat.imageUrl ? (
                      <img
                        src={cat.imageUrl}
                        alt={cat.name}
                        className="gn-cat-photo-bg"
                        loading="lazy"
                      />
                    ) : null}
                    <div className="gn-cat-photo-scrim" />

                    <div className="gn-cat-photo-top">
                      <div className="gn-cat-photo-check">
                        {isSelected ? <Check size={12} strokeWidth={3.5} /> : null}
                      </div>
                    </div>

                    <div className="gn-cat-photo-bottom">
                      <div className="gn-cat-photo-name">{cat.name}</div>
                      <div className="gn-cat-photo-desc">{cat.desc || "Curated feed"}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* STEP 3: IDENTITY & CUSTOM AVATAR UPLOAD */}
        {step === "identity" && (
          <div className="gn-id-studio">
            <div className="gn-title-group">
              <div className="gn-step-tag">Step 2 of 3 · Profile &amp; Handle</div>
              <h1 className="gn-title">Claim your identity</h1>
              <p className="gn-subtitle">Upload your photo or pick a theme, then choose your handle.</p>
            </div>

            {/* Dedicated Hero Avatar Showcase */}
            <div className="gn-avatar-hero-container">
              <div
                className="gn-avatar-hero-ring"
                style={{
                  background: data.avatarUrl ? "linear-gradient(135deg, #ff5722, #ff9800)" : activePalette.gradient,
                  boxShadow: `0 0 32px ${data.avatarUrl ? "rgba(255,87,34,0.4)" : activePalette.glow}`,
                }}
              >
                <div className="gn-avatar-hero-inner">
                  {data.avatarUrl ? (
                    <img
                      src={data.avatarUrl}
                      alt="Uploaded Avatar"
                      className={`gn-avatar-hero-img ${avatarFit === "contain" ? "gn-avatar-hero-img--contain" : ""}`}
                    />
                  ) : (
                    <span className="gn-avatar-hero-initial">{initialLetter}</span>
                  )}
                </div>
              </div>

              {/* Action buttons under hero avatar */}
              <div className="gn-avatar-hero-actions">
                <button
                  type="button"
                  className="gn-avatar-upload-btn"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Camera size={15} strokeWidth={2.4} />
                  <span>{data.avatarUrl ? "Change Photo" : "Upload Custom Avatar"}</span>
                </button>

                {data.avatarUrl && (
                  <button
                    type="button"
                    className="gn-avatar-fit-toggle"
                    onClick={() => setAvatarFit(avatarFit === "cover" ? "contain" : "cover")}
                  >
                    {avatarFit === "cover" ? "🔍 Zoom: Fill" : "🖼️ Fit Whole Image"}
                  </button>
                )}

                {data.avatarUrl && (
                  <button
                    type="button"
                    className="gn-avatar-remove-btn"
                    onClick={handleRemoveAvatar}
                  >
                    <X size={13} style={{ display: "inline", verticalAlign: "middle", marginRight: 2 }} />
                    Remove
                  </button>
                )}
              </div>
            </div>

            {/* Live VIP Pass Card */}
            <div className="gn-vip-preview-card">
              <div
                className="gn-vip-avatar"
                style={{
                  background: data.avatarUrl ? "transparent" : activePalette.gradient,
                  boxShadow: `0 0 20px ${activePalette.glow}`,
                }}
              >
                {data.avatarUrl ? (
                  <img
                    src={data.avatarUrl}
                    alt="Avatar"
                    className={avatarFit === "contain" ? "gn-avatar-hero-img--contain" : ""}
                  />
                ) : (
                  initialLetter
                )}
              </div>
              <div className="gn-vip-meta" style={{ flex: 1, minWidth: 0, overflow: "hidden" }}>
                <div className="gn-vip-tag">Founding Member 2026</div>
                <div
                  className="gn-vip-name"
                  style={{
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                    maxWidth: "100%",
                  }}
                >
                  {data.displayName || data.username || "Member"}
                </div>
                <div
                  className="gn-vip-handle"
                  style={{
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                    maxWidth: "100%",
                  }}
                >
                  @{data.username || "handle"}
                </div>
              </div>
              <CheckCircle2 size={20} strokeWidth={2.4} style={{ color: "#ff7e54", flexShrink: 0 }} />
            </div>

            {/* Palette Swatches (for users who prefer initials/gradients) */}
            <div className="gn-palette-row">
              <span className="gn-palette-label">Theme Color</span>
              <div className="gn-swatches" role="radiogroup" aria-label="Avatar theme colors">
                {AVATAR_PALETTES.map((p) => {
                  const isCurrent = data.avatarColor === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      className={`gn-swatch-circle ${isCurrent ? "gn-swatch-circle--active" : ""}`}
                      style={{ background: p.gradient }}
                      onClick={() => setData((prev) => ({ ...prev, avatarColor: p.id }))}
                      aria-label={p.name}
                      aria-checked={isCurrent}
                      role="radio"
                    />
                  );
                })}
              </div>
            </div>

            {/* Display Name Input */}
            <div className="gn-input-wrapper">
              <label htmlFor="gn-name" className="gn-input-label">
                Display Name
              </label>
              <div className="gn-input-bar">
                <input
                  id="gn-name"
                  type="text"
                  className="gn-input-core"
                  placeholder="e.g. Alex Doe"
                  value={data.displayName}
                  maxLength={40}
                  onChange={(e) => {
                    setData((prev) => ({
                      ...prev,
                      displayName: e.target.value,
                    }));
                  }}
                />
              </div>
            </div>

            {/* Handle Input */}
            <div className="gn-input-wrapper">
              <label htmlFor="gn-handle" className="gn-input-label">
                Your Unique Handle
              </label>
              <div className="gn-input-bar">
                <span className="gn-input-at-symbol">@</span>
                <input
                  id="gn-handle"
                  type="text"
                  className="gn-input-core"
                  placeholder="your_handle"
                  value={data.username}
                  maxLength={30}
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  onChange={(e) => {
                    const clean = e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "");
                    setData((prev) => ({
                      ...prev,
                      username: clean,
                      displayName: prev.displayName || (clean ? clean.charAt(0).toUpperCase() + clean.slice(1) : ""),
                    }));
                  }}
                />
              </div>

              <div
                className={`gn-input-feedback ${
                  isHandleReady ? "gn-input-feedback--valid" : "gn-input-feedback--muted"
                }`}
                style={{ overflow: "hidden", textOverflow: "ellipsis", wordBreak: "break-all" }}
              >
                {isHandleReady ? (
                  <>
                    <Check size={14} strokeWidth={3} />
                    <span>@{data.username} is available!</span>
                  </>
                ) : (
                  <span>Minimum 3 characters (letters, numbers, underscores)</span>
                )}
              </div>
            </div>
          </div>
        )}

        {/* STEP 4: INTENT / ROLE (CUSTOM HANDCRAFTED ICON MARKS) */}
        {step === "intent" && (
          <div>
            <div className="gn-title-group">
              <div className="gn-step-tag">Step 3 of 3 · Experience Mode</div>
              <h1 className="gn-title">What brings you here?</h1>
              <p className="gn-subtitle">Pick how you want to start. You can change this anytime.</p>
            </div>

            <div className="gn-role-container" role="radiogroup" aria-label="Select your role">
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
                  <div className="gn-minimal-sub">
                    <span>Post reviews with affiliate links</span>
                    <span className="gn-minimal-badge">Application needed</span>
                  </div>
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
                  <div className="gn-minimal-sub">
                    <span>Book display slots on Deals page</span>
                    <span className="gn-minimal-badge">Application needed</span>
                  </div>
                </div>
                <div className="gn-minimal-check">
                  {data.intent === "brand" ? <Check size={12} strokeWidth={3.5} /> : null}
                </div>
              </button>
            </div>
          </div>
        )}

        {/* STEP 5: READY / CELEBRATION (DIGITAL MEMBER PASS) */}
        {step === "ready" && (
          <div className="gn-pass-container">
            <div className="gn-celebrate-header">
              <div className="gn-celebrate-badge">
                <Star size={24} strokeWidth={2.6} />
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
                  Your discovery member pass is issued.
                </p>
              </div>
            </div>

            {/* Apple Wallet Style Pass */}
            <div className="gn-digital-pass">
              <div className="gn-pass-top">
                <span className="gn-pass-brand-label">Getnayi Member Pass</span>
                <span className="gn-pass-id-chip">#GN-2026</span>
              </div>

              <div className="gn-pass-user-strip" style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
                <div
                  className="gn-pass-avatar"
                  style={{
                    background: data.avatarUrl ? "transparent" : activePalette.gradient,
                    boxShadow: `0 0 16px ${activePalette.glow}`,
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

              <div className="gn-pass-separator" />

              <div className="gn-pass-data-grid">
                <div>
                  <div className="gn-pass-field-title">Selected Mode</div>
                  <div className="gn-pass-field-val">
                    {data.intent === "user" && "🛍️ Discovery Member"}
                    {data.intent === "creator" && "🎬 Creator (Applicant)"}
                    {data.intent === "brand" && "🏷️ Brand (Applicant)"}
                  </div>
                </div>
                <div>
                  <div className="gn-pass-field-title">Platform Access</div>
                  <div
                    className="gn-pass-field-val"
                    style={{ color: data.intent === "user" ? "#34d399" : "#f59e0b" }}
                  >
                    {data.intent === "user" ? "● Ready to Explore" : "⏳ Application Required"}
                  </div>
                </div>
              </div>

              {/* Informational notice based on discovery platform rules */}
              {data.intent === "user" ? (
                <div className="gn-pass-notice">
                  <div className="gn-pass-notice-title">✦ Video Discovery Feed</div>
                  <div className="gn-pass-notice-body">
                    Watch creator reviews &amp; recommendations. Tapping deals will open the official seller store or app.
                  </div>
                </div>
              ) : data.intent === "creator" ? (
                <div className="gn-pass-notice gn-pass-notice--amber">
                  <div className="gn-pass-notice-title">⏳ Creator Application Required</div>
                  <div className="gn-pass-notice-body">
                    Creators showcase videos with external affiliate links. Complete onboarding to submit your Creator Application for approval.
                  </div>
                </div>
              ) : (
                <div className="gn-pass-notice gn-pass-notice--amber">
                  <div className="gn-pass-notice-title">⏳ Brand Verification Required</div>
                  <div className="gn-pass-notice-body">
                    Brands purchase display slots on our Deals page. Complete onboarding to submit your Brand Application for review.
                  </div>
                </div>
              )}

              <div>
                <div className="gn-pass-field-title">
                  Subscribed Topics ({data.selectedCategories.length})
                </div>
                <div className="gn-pass-interests-wrap">
                  {data.selectedCategories.length > 0 ? (
                    data.selectedCategories.map((slug) => (
                      <span key={slug} className="gn-pass-interest-tag">
                        {categoryNameMap[slug] || slug}
                      </span>
                    ))
                  ) : (
                    <span style={{ fontSize: 12, color: "rgba(255,255,255,0.4)" }}>
                      General Feed (None Selected)
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* ==================== STICKY BOTTOM ACTION BAR ==================== */}
      <footer className="gn-bottom-bar">
        {step === "welcome" && (
          <div className="gn-welcome-footer-action">
            <button type="button" className="gn-btn-primary" onClick={goNext}>
              <span>Start Curating Your Feed</span>
              <ArrowRight size={18} strokeWidth={2.8} />
            </button>
            <p className="gn-welcome-footer-note">
              Takes 30 seconds · No credit card required
            </p>
          </div>
        )}

        {step === "interests" && (
          <button
            type="button"
            className="gn-btn-primary"
            onClick={goNext}
            disabled={!isInterestsReady}
          >
            <span>
              {isInterestsReady
                ? `Continue (${data.selectedCategories.length} selected)`
                : `Select at least 3 (${data.selectedCategories.length}/3)`}
            </span>
            <ArrowRight size={18} strokeWidth={2.8} />
          </button>
        )}

        {step === "identity" && (
          <button
            type="button"
            className="gn-btn-primary"
            onClick={goNext}
            disabled={!isHandleReady}
          >
            <span>Looks Great</span>
            <ArrowRight size={18} strokeWidth={2.8} />
          </button>
        )}

        {step === "intent" && (
          <button type="button" className="gn-btn-primary" onClick={goNext}>
            <span>Continue</span>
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
              onClick={() => {
                if (onComplete) {
                  onComplete(data);
                } else {
                  const target =
                    data.intent === "creator"
                      ? "/settings/billing?intent=creator"
                      : data.intent === "brand"
                        ? "/brand/application"
                        : "/feed";
                  alert(
                    `🚀 Onboarding Complete!\n\nPayload:\nUsername: @${data.username}\nRole: ${data.intent}\nCategories: ${data.selectedCategories.join(", ")}\nCustom Avatar: ${data.avatarUrl ? "Yes" : "No"}\n\nNext Destination: ${target}`
                  );
                }
              }}
            >
              {isSubmitting ? (
                <>
                  <Loader2 size={19} className="animate-spin" />
                  <span>Launching Getnayi…</span>
                </>
              ) : data.intent === "creator" ? (
                <>
                  <span>Continue to Creator Application</span>
                  <ArrowRight size={18} strokeWidth={2.8} />
                </>
              ) : data.intent === "brand" ? (
                <>
                  <span>Continue to Brand Application</span>
                  <ArrowRight size={18} strokeWidth={2.8} />
                </>
              ) : (
                <>
                  <Flame size={19} strokeWidth={2.6} />
                  <span>Launch Discovery Feed</span>
                </>
              )}
            </button>
            <button
              type="button"
              className="gn-btn-secondary"
              onClick={showPreviewBar ? handleReset : () => setStep("interests")}
              disabled={isSubmitting}
            >
              {showPreviewBar ? "↺ Reset & Test Flow Again" : "↺ Review Selections"}
            </button>
          </>
        )}
      </footer>
    </div>
  );
}
