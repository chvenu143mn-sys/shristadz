"use client";

import React, { useState, useCallback } from "react";
import OnboardingShell from "@/features/auth/onboarding/OnboardingShell";
import WelcomeScreen, { type CreatorTile } from "@/features/auth/onboarding/WelcomeScreen";
import InterestsScreen, { type CategoryOption } from "@/features/auth/onboarding/InterestsScreen";
import UsernameScreen from "@/features/auth/onboarding/UsernameScreen";
import IntentScreen from "@/features/auth/onboarding/IntentScreen";
import "@/features/auth/auth.css";

export default function DesktopOnboardingView({
  categories = [],
  creators = [],
  initialUsername = "",
}: {
  categories: CategoryOption[];
  creators?: CreatorTile[];
  initialUsername?: string;
}) {
  const [step, setStep] = useState<number>(0);
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [username, setUsername] = useState<string>(initialUsername || "alex");
  const [intent, setIntent] = useState<"user" | "creator" | "brand">("user");

  const goNext = useCallback(() => {
    setStep((prev) => Math.min(3, prev + 1));
  }, []);

  const goBack = useCallback(() => {
    setStep((prev) => Math.max(0, prev - 1));
  }, []);

  const handleSkip = useCallback(() => {
    setStep(3);
  }, []);

  const toggleCategory = useCallback((slug: string) => {
    setSelectedCategories((prev) =>
      prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug]
    );
  }, []);

  const tunedFor = selectedCategories
    .filter((s) => categories.some((c) => c.slug === s))
    .map((s) => categories.find((c) => c.slug === s)?.name ?? "");

  const footerContent = (
    <>
      {step === 3 && (
        <>
          <button
            type="button"
            className="au-onbCta"
            onClick={() => {
              alert(
                `💻 Earlier Desktop Flow Completed!\n\nPayload:\nHandle: @${username}\nCategories: ${selectedCategories.join(", ") || "None"}\nRole Intent: ${intent}`
              );
            }}
          >
            {intent === "creator"
              ? "Start as Creator →"
              : intent === "brand"
              ? "Book Brand Deal Slots →"
              : "Launch Discovery Feed →"}
          </button>
          <p className="au-onbMicro">Switch anytime in Settings.</p>
        </>
      )}
    </>
  );

  return (
    <div className="gn-desktop-sandbox-wrapper">
      <OnboardingShell
        step={(step + 1) as 1 | 2 | 3 | 4}
        showBack={step > 0}
        showSkip={step !== 2}
        onBack={goBack}
        onSkip={handleSkip}
        footer={footerContent}
      >
        <div className="au-onbStep" key={step}>
          {step === 0 && (
            <WelcomeScreen onStart={goNext} creators={creators} />
          )}

          {step === 1 && (
            <InterestsScreen
              categories={categories}
              selected={selectedCategories}
              onToggle={toggleCategory}
              onContinue={goNext}
            />
          )}

          {step === 2 && (
            <UsernameScreen
              currentUsername={username}
              onComplete={(u) => {
                setUsername(u);
                goNext();
              }}
            />
          )}

          {step === 3 && (
            <IntentScreen
              tunedFor={tunedFor}
              handle={username}
              selected={intent}
              onSelect={setIntent}
            />
          )}
        </div>
      </OnboardingShell>
    </div>
  );
}
