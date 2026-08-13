"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, ShieldCheck, ShoppingBag } from "lucide-react";
import { useApp } from "@/store";
import { Button } from "@/components/ui/Button";
import { DiscoveryPath } from "@/components/illustrations/DiscoveryPath";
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

export default function OnboardingPage() {
  const [step, setStep] = useState(0);
  const router = useRouter();
  const { completeOnboarding } = useApp();

  const next = () => {
    if (step < slides.length - 1) {
      setStep(step + 1);
    } else {
      completeOnboarding();
      router.replace("/login");
    }
  };

  const skip = () => {
    completeOnboarding();
    router.replace("/login");
  };

  const { icon: Icon, title, body } = slides[step];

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
        <DiscoveryPath size={240} animate={false} progress={step / (slides.length - 1)} />
      </div>

      <div className="flex flex-1 flex-col px-6 pt-6">
        <div key={step} className="animate-fade-in">
          <div className="flex h-12 w-12 items-center justify-center rounded-rlg bg-surface-2 text-ink">
            <Icon size={24} strokeWidth={1.75} />
          </div>
          <h1 className="mt-5 text-display tracking-tight text-ink">{title}</h1>
          <p className="mt-3 text-body leading-relaxed text-ink-2">{body}</p>
        </div>

        <div className="mt-auto flex flex-col gap-5 pb-[calc(32px+env(safe-area-inset-bottom))]">
          <div className="flex items-center justify-center gap-1.5">
            {slides.map((_, i) => (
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
            {step === slides.length - 1 ? "Get started" : "Continue"}
          </Button>
        </div>
      </div>
    </main>
  );
}
