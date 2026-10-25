"use client";

/**
 * Getnayi Adaptive Onboarding Flow (Mobile PWA & Desktop)
 * Features:
 * - 4-step progressive onboarding: Welcome → Interests → Username → Intent
 * - True 9:16 vertical creator cards on Welcome
 * - Custom Lucide vector badges on Interests tiles
 * - Verified handle availability & unique profile claiming
 * - Dynamic mode selection (Viewer / Creator / Brand) with server-persisted intent
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { OnboardingStep } from "@/lib/flow/state";
import { completeOnboarding, saveOnboardingStep, saveOnboardingIntent } from "@/lib/supabase/flow-actions";
import { trackEvent } from "@/services/analytics";
import OnboardingShell from "./OnboardingShell";
import WelcomeScreen, { type CreatorTile } from "./WelcomeScreen";
import InterestsScreen, { type CategoryOption } from "./InterestsScreen";
import UsernameScreen from "./UsernameScreen";
import IntentScreen from "./IntentScreen";

const STORAGE_KEY = "getnayi:ob-selections";
const STEP_ORDER: OnboardingStep[] = ["welcome", "interests", "username", "creator-intent"];

function loadStoredIds(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as { ids?: unknown };
    return Array.isArray(parsed.ids) ? parsed.ids.filter((i): i is string => typeof i === "string") : [];
  } catch {
    return [];
  }
}

export default function OnboardingFlow({
  resumeStep,
  username,
  categories,
  creators = [],
}: {
  resumeStep: OnboardingStep;
  username?: string | null;
  categories: CategoryOption[];
  creators?: CreatorTile[];
}) {
  const startIndex = Math.max(0, STEP_ORDER.indexOf(resumeStep));
  const [step, setStep] = useState(startIndex);
  const [selected, setSelected] = useState<string[]>(() => loadStoredIds());
  const [savedUsername, setSavedUsername] = useState<string | null>(null);
  const [intentChoice, setIntentChoice] = useState<"user" | "creator" | "brand">("user");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  const persisted = useRef<Set<OnboardingStep>>(new Set());
  const savingRef = useRef(false);

  useEffect(() => {
    setSelected(loadStoredIds());
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ ids: selected }));
    } catch {
      return;
    }
  }, [selected]);

  const checkpoint = useCallback((id: OnboardingStep) => {
    if (persisted.current.has(id)) return;
    persisted.current.add(id);
    void saveOnboardingStep(id);
  }, []);

  useEffect(() => {
    checkpoint(STEP_ORDER[step]);
  }, [step, checkpoint]);

  const finish = useCallback(
    async (redirectTo?: string) => {
      if (saving || savingRef.current) return;
      savingRef.current = true;
      setSaving(true);
      setError(null);
      const slugs = selected.filter((s) => categories.some((c) => c.slug === s));
      const result = await completeOnboarding(
        undefined,
        savedUsername ?? username ?? undefined,
        undefined,
        slugs.length > 0 ? slugs : undefined,
      );
      setSaving(false);
      savingRef.current = false;
      if (!result.ok) {
        setError(result.error ?? "We couldn't save your preferences.");
        return;
      }
      trackEvent({
        name: "onboarding_completed",
        properties: {
          choseUsername: Boolean(savedUsername ?? username),
          choseInterests: slugs.length > 0,
        },
      });
      router.replace(redirectTo ?? result.destination ?? "/feed");
      router.refresh();
    },
    [saving, selected, categories, savedUsername, username, router],
  );

  const nextFromWelcome = () => setStep(1);
  const nextFromInterests = () => setStep(2);
  const back = () => setStep((s) => Math.max(0, s - 1));
  const skipFlow = useCallback(() => {
    if (saving || savingRef.current) return;
    void finish("/feed");
  }, [finish, saving]);

  const toggle = useCallback((slug: string) => {
    setSelected((s) => (s.includes(slug) ? s.filter((x) => x !== slug) : [...s, slug]));
  }, []);

  const choosePath = useCallback(
    async (path: "user" | "creator" | "brand") => {
      if (saving || savingRef.current) return;
      savingRef.current = true;
      const intent = path === "creator" ? "CREATOR" : path === "brand" ? "BRAND" : null;
      try {
        await saveOnboardingIntent(intent);
      } catch (err) {
        console.error("[flow] saveOnboardingIntent failed:", err instanceof Error ? err.message : String(err));
      }
      trackEvent({ name: "path_choice", properties: { path } });
      savingRef.current = false;
      await finish(
        path === "creator"
          ? "/settings/billing?intent=creator"
          : path === "brand"
            ? "/brand/application"
            : "/feed",
      );
    },
    [finish, saving],
  );

  const tunedFor = selected
    .filter((s) => categories.some((c) => c.slug === s))
    .map((s) => categories.find((c) => c.slug === s)?.name ?? "");

  return (
    <div>
      <OnboardingShell
        step={(step + 1) as 1 | 2 | 3 | 4}
        showBack={step > 0}
        showSkip={step !== 2 && !saving}
        onBack={back}
        onSkip={skipFlow}
        footer={
          <>
            {error ? (
              <p className="au-onbAlert" role="alert">
                {error}
                <button type="button" onClick={() => void finish("/feed")} disabled={saving}>
                  Retry
                </button>
              </p>
            ) : null}
            {step === 3 ? (
              <>
                <button
                  type="button"
                  className="au-onbCta"
                  disabled={saving}
                  onClick={() => void choosePath(intentChoice)}
                >
                  {intentChoice === "creator"
                    ? "Start as Creator →"
                    : intentChoice === "brand"
                      ? "Book Brand Deal Slots →"
                      : "Launch Discovery Feed →"}
                </button>
                <p className="au-onbMicro">Switch anytime in Settings.</p>
              </>
            ) : null}
          </>
        }
      >
        <div className="au-onbStep" key={STEP_ORDER[step]}>
          {step === 0 ? <WelcomeScreen onStart={nextFromWelcome} creators={creators} /> : null}
          {step === 1 ? (
            <InterestsScreen categories={categories} selected={selected} onToggle={toggle} onContinue={nextFromInterests} />
          ) : null}
          {step === 2 ? (
            <UsernameScreen
              currentUsername={username ?? null}
              onComplete={(value) => {
                setSavedUsername(value);
                setStep(3);
              }}
            />
          ) : null}
          {step === 3 ? (
            <IntentScreen
              tunedFor={tunedFor}
              handle={savedUsername ?? username ?? undefined}
              selected={intentChoice}
              onSelect={setIntentChoice}
            />
          ) : null}
        </div>
      </OnboardingShell>
    </div>
  );
}
