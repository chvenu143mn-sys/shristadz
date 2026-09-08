"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, ShieldCheck, ShoppingBag, Sparkles } from "lucide-react";
import { useApp } from "@/store";

import { storageService } from "@/services/storage";
import {
  SKIN_TYPES,
  SKIN_CONCERNS,
  HAIR_CONCERNS,
  PRICE_BANDS,
  BEAUTY_PROFILE_KEY,
  defaultBeautyProfile,
  type BeautyProfile,
} from "@/lib/constants";
import { DiscoveryPath } from "@/components/illustrations/DiscoveryPath";
import "@/features/auth/auth.css";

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
      className={active ? "au-chip au-chip--active" : "au-chip"}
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
    router.replace("/feed");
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
    router.replace("/feed");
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
    <main className="au-onboardingMain">
      <button type="button" onClick={skip} className="au-skipBtn">
        Skip
      </button>

      <div className="au-onboardingHero" aria-hidden>
        <DiscoveryPath size={160} variant="path" animate={false} />
      </div>

      <div className="au-onboardingBody">
        {slide ? (
          <div key={step}>
            <div className="au-onboardingIcon">
              <slide.icon size={24} strokeWidth={1.75} />
            </div>
            <h1 className="au-onboardingTitle">{slide.title}</h1>
            <p className="au-onboardingBodyText">{slide.body}</p>
          </div>
        ) : (
          <div>
            <div className="au-onboardingIcon">
              <Sparkles size={24} strokeWidth={1.75} />
            </div>
            <h1 className="au-onboardingTitle">Tell us about you</h1>
            <p className="au-onboardingBodyText">
              We&apos;ll show videos for skin like yours, in your budget. You can change this anytime.
            </p>

            <div className="au-onboardingSection">
              <p className="au-onboardingLabel">Skin type</p>
              <div className="au-chipRow">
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

            <div className="au-onboardingSection">
              <p className="au-onboardingLabel">Skin concerns (up to 5 total)</p>
              <div className="au-chipRow">
                {SKIN_CONCERNS.map((c) => (
                  <ChipToggle
                    key={c.id}
                    label={c.label}
                    active={profile.concerns.includes(c.id)}
                    onClick={() => toggleConcern(c.id)}
                  />
                ))}
              </div>
            </div>

            <div className="au-onboardingSection">
              <p className="au-onboardingLabel">Hair concerns</p>
              <div className="au-chipRow">
                {HAIR_CONCERNS.map((c) => (
                  <ChipToggle
                    key={c.id}
                    label={c.label}
                    active={profile.concerns.includes(c.id)}
                    onClick={() => toggleConcern(c.id)}
                  />
                ))}
              </div>
            </div>

            <div className="au-onboardingSection">
              <p className="au-onboardingLabel">Usual budget</p>
              <div className="au-chipRow">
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

        <div className="au-onboardingFooter">
          <div className="au-dots" role="status" aria-label={`Step ${step + 1} of ${PICKER_STEP + 1}`}>
            {Array.from({ length: PICKER_STEP + 1 }).map((_, i) => (
              <span key={i} className={i === step ? "au-dot au-dot--active" : "au-dot"} />
            ))}
          </div>
          <p className="au-onboardingStep">Step {step + 1} of {PICKER_STEP + 1}</p>
          <button type="button" onClick={next} className="au-btn au-btn--primary">
            {isPicker ? "See my feed" : "Continue"}
          </button>
        </div>
      </div>
    </main>
  );
}
