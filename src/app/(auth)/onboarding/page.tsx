"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, ShieldCheck, ShoppingBag, Sparkles } from "lucide-react";
import { useApp } from "@/store";
import { Button } from "@/components/ui/Button";
import { DiscoveryPath } from "@/components/illustrations/DiscoveryPath";
import { storageService } from "@/services/storage";
import {
  SKIN_TYPES,
  BEAUTY_CONCERNS,
  PRICE_BANDS,
  BEAUTY_PROFILE_KEY,
  defaultBeautyProfile,
  type BeautyProfile,
} from "@/lib/constants";
import { cn } from "@/utils/cn";

const slides = [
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
  {
    icon: ShoppingBag,
    title: "From video to product in one tap",
    body: "Tap a product to open the seller's site. Discovery to checkout in under 30 seconds.",
  },
];

const PICKER_STEP = slides.length;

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
      className={cn(
        "rounded-full border px-3.5 py-2 text-caption transition-colors duration-state ease-calm",
        active
          ? "border-accent bg-accent-soft text-ink"
          : "border-line bg-surface text-ink-2 hover:border-line-strong hover:text-ink"
      )}
    >
      {label}
    </button>
  );
}

export default function OnboardingPage() {
  const [step, setStep] = useState(0);
  const [profile, setProfile] = useState<BeautyProfile>(defaultBeautyProfile);
  const router = useRouter();
  const { completeOnboarding } = useApp();

  const finish = () => {
    storageService.set(BEAUTY_PROFILE_KEY, profile);
    completeOnboarding();
    router.replace("/login");
  };

  const next = () => {
    if (step < PICKER_STEP) {
      setStep(step + 1);
    } else {
      finish();
    }
  };

  const skip = () => {
    storageService.set(BEAUTY_PROFILE_KEY, profile);
    completeOnboarding();
    router.replace("/login");
  };

  const toggleConcern = (id: string) => {
    setProfile((p) => ({
      ...p,
      concerns: p.concerns.includes(id)
        ? p.concerns.filter((c) => c !== id)
        : [...p.concerns, id].slice(0, 5),
    }));
  };

  const isPicker = step === PICKER_STEP;
  const slide = isPicker ? null : slides[step];

  return (
    <main className="relative flex min-h-[100dvh] flex-col bg-bg">
      <button
        type="button"
        onClick={skip}
        className="absolute right-4 z-10 rounded-full bg-surface-2 px-3.5 py-1.5 text-caption font-medium text-ink-2 transition-colors duration-state ease-calm hover:text-ink active:bg-surface"
        style={{
          top: "calc(16px + env(safe-area-inset-top))",
          right: "calc(16px + env(safe-area-inset-right))",
        }}
      >
        Skip
      </button>

      <div className="flex h-[240px] items-center justify-center">
        <DiscoveryPath size={240} animate={false} progress={step / PICKER_STEP} />
      </div>

      <div className="flex flex-1 flex-col px-6 pt-6">
        {slide ? (
          <div key={step} className="animate-fade-in">
            <div className="flex h-12 w-12 items-center justify-center rounded-rlg bg-surface-2 text-ink">
              <slide.icon size={24} strokeWidth={1.75} />
            </div>
            <h1 className="mt-5 text-display tracking-tight text-ink">{slide.title}</h1>
            <p className="mt-3 text-body leading-relaxed text-ink-2">{slide.body}</p>
          </div>
        ) : (
          <div className="animate-fade-in">
            <div className="flex h-12 w-12 items-center justify-center rounded-rlg bg-surface-2 text-ink">
              <Sparkles size={24} strokeWidth={1.75} />
            </div>
            <h1 className="mt-5 text-display tracking-tight text-ink">Tell us about you</h1>
            <p className="mt-3 text-body leading-relaxed text-ink-2">
              We&apos;ll show videos for skin like yours, in your budget. You can change this anytime.
            </p>

            <div className="mt-6">
              <p className="text-label text-ink-2">Skin type</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {SKIN_TYPES.map((s) => (
                  <ChipToggle
                    key={s.id}
                    label={s.label}
                    active={profile.skinType === s.id}
                    onClick={() =>
                      setProfile((p) => ({ ...p, skinType: p.skinType === s.id ? null : s.id }))
                    }
                  />
                ))}
              </div>
            </div>

            <div className="mt-5">
              <p className="text-label text-ink-2">What are you dealing with? (up to 5)</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {BEAUTY_CONCERNS.map((c) => (
                  <ChipToggle
                    key={c.id}
                    label={c.label}
                    active={profile.concerns.includes(c.id)}
                    onClick={() => toggleConcern(c.id)}
                  />
                ))}
              </div>
            </div>

            <div className="mt-5">
              <p className="text-label text-ink-2">Usual budget</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {PRICE_BANDS.map((b) => (
                  <ChipToggle
                    key={b.id}
                    label={b.label}
                    active={profile.priceBand === b.id}
                    onClick={() =>
                      setProfile((p) => ({ ...p, priceBand: p.priceBand === b.id ? null : b.id }))
                    }
                  />
                ))}
              </div>
            </div>
          </div>
        )}

        <div className="mt-auto flex flex-col gap-5 pb-[calc(32px+env(safe-area-inset-bottom))]">
          <div className="flex items-center justify-center gap-1.5">
            {Array.from({ length: PICKER_STEP + 1 }).map((_, i) => (
              <span
                key={i}
                className={cn(
                  "h-1.5 rounded-full transition-all duration-state ease-calm",
                  i === step ? "w-6 bg-ink" : "w-1.5 bg-ink-3"
                )}
              />
            ))}
          </div>
          <Button fullWidth size="lg" onClick={next}>
            {isPicker ? "Done" : "Continue"}
          </Button>
        </div>
      </div>
    </main>
  );
}

