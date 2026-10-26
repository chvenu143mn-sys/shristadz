"use client";

import React, { useState, useCallback, useMemo, useEffect } from "react";
import { saveOnboardingStep } from "@/lib/supabase/flow-actions";
import InteractivePreviewBar from "./components/InteractivePreviewBar";
import OnboardingHeader from "./components/OnboardingHeader";
import WelcomeHeroStep from "./screens/WelcomeHeroStep";
import InterestsStep from "./screens/InterestsStep";
import ProfileIdentityStep from "./screens/ProfileIdentityStep";
import IntentStep from "./screens/IntentStep";
import ReadyLaunchStep from "./screens/ReadyLaunchStep";
import type {
  CategoryItem,
  CreatorHighlight,
  StepKey,
  TempOnboardingData,
  OnboardingRole,
} from "../types";
import "./praised-desktop.css";

const STEP_ORDER: StepKey[] = ["welcome", "interests", "identity", "intent", "ready"];

const STEP_TITLES: Record<StepKey, string> = {
  welcome: "Discover Getnayi",
  interests: "Curate Topics",
  identity: "Claim Identity",
  intent: "Choose Mode",
  ready: "Ready to Launch",
};

const INITIAL_DATA: TempOnboardingData = {
  username: "",
  displayName: "",
  bio: "",
  avatarColor: "fire",
  selectedCategories: [],
  intent: "user",
};

export default function PraisedDesktopFlow({
  categories = [],
  creators = [],
  initialUsername = "",
  initialName = "",
  initialAvatarUrl = null,
  showPreviewBar = true,
  onComplete,
  isSubmitting = false,
  submitError = null,
}: {
  categories: CategoryItem[];
  creators: CreatorHighlight[];
  initialUsername?: string;
  initialName?: string;
  initialAvatarUrl?: string | null;
  showPreviewBar?: boolean;
  onComplete?: (data: TempOnboardingData) => void;
  isSubmitting?: boolean;
  submitError?: string | null;
}) {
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

  const [step, setStep] = useState<StepKey>("interests");
  const [data, setData] = useState<TempOnboardingData>(() => ({
    ...INITIAL_DATA,
    username: suggestedHandle,
    displayName: initialName || initialUsername || "Member",
    avatarUrl: initialAvatarUrl || null,
  }));
  const [isLiveApi, setIsLiveApi] = useState(true);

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

  const categoryMap = useMemo(() => {
    const map: Record<string, string> = {};
    categories.forEach((c) => {
      map[c.slug] = c.name;
    });
    return map;
  }, [categories]);

  const currentIndex = STEP_ORDER.indexOf(step);
  const stepNumber = Math.min(4, Math.max(1, currentIndex)); // Steps 1 to 4 for header progress

  // Step transitions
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
    // Skip to feed / ready
    setStep("ready");
  }, []);

  // Form updates
  const updateData = useCallback((updates: Partial<TempOnboardingData>) => {
    setData((prev) => ({ ...prev, ...updates }));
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

  // Sandbox helper: Quick Fill
  const handleAutofill = useCallback(() => {
    const sampleSlugs = categories.slice(0, 4).map((c) => c.slug);
    setData({
      username: "arjun_finds",
      displayName: "Arjun Varma",
      bio: "Minimalist street style & unboxing daily tech deals.",
      avatarColor: "fire",
      selectedCategories: sampleSlugs.length > 0 ? sampleSlugs : ["fashion", "tech", "streetwear"],
      intent: "user",
    });
    setStep("identity");
  }, [categories]);

  // Sandbox helper: Reset
  const handleReset = useCallback(() => {
    setData(INITIAL_DATA);
    setStep("welcome");
  }, []);

  return (
    <div className="tob-canvas">
      {/* Ambient background glows */}
      <div className="tob-glow-top" aria-hidden="true" />
      <div className="tob-glow-bottom" aria-hidden="true" />

      {/* Reviewer top toolbar (sandbox mode only) */}
      {showPreviewBar && (
        <InteractivePreviewBar
          currentStep={step}
          onSelectStep={setStep}
          onReset={handleReset}
          onAutofill={handleAutofill}
          isLiveApi={isLiveApi}
          onToggleLiveApi={() => setIsLiveApi((v) => !v)}
        />
      )}

      {/* Main card stage */}
      <main className="tob-main">
        <div className={`tob-card ${step === "identity" ? "tob-card--wide" : ""}`}>
          {step !== "welcome" && step !== "ready" && (
            <OnboardingHeader
              stepNumber={stepNumber}
              totalSteps={4}
              title={STEP_TITLES[step]}
              showBack={currentIndex > 0}
              showSkip={step === "interests" || step === "intent"}
              onBack={goBack}
              onSkip={handleSkip}
            />
          )}

          {step === "welcome" && (
            <WelcomeHeroStep
              creators={creators}
              onStart={goNext}
            />
          )}

          {step === "interests" && (
            <InterestsStep
              categories={categories}
              selectedSlugs={data.selectedCategories}
              onToggleCategory={toggleCategory}
              onContinue={goNext}
            />
          )}

          {step === "identity" && (
            <ProfileIdentityStep
              username={data.username}
              displayName={data.displayName}
              bio={data.bio}
              avatarColor={data.avatarColor}
              avatarUrl={data.avatarUrl}
              selectedCategories={data.selectedCategories}
              categoryNames={categoryMap}
              isLiveApi={isLiveApi}
              onChange={updateData}
              onContinue={goNext}
            />
          )}

          {step === "intent" && (
            <IntentStep
              selectedRole={data.intent}
              onSelectRole={(role: OnboardingRole) => updateData({ intent: role })}
              onContinue={goNext}
            />
          )}

          {step === "ready" && (
            <ReadyLaunchStep
              data={data}
              categoryNames={categoryMap}
              onRestart={handleReset}
              onLaunch={() => {
                if (onComplete) {
                  onComplete(data);
                } else {
                  console.log("[PraisedDesktopFlow] Ready to launch with payload:", data);
                }
              }}
              isSubmitting={isSubmitting}
              submitError={submitError}
              showPreviewBar={showPreviewBar}
            />
          )}
        </div>
      </main>
    </div>
  );
}
