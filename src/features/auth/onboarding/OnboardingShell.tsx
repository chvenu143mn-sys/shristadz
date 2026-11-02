"use client";

import { ChevronLeft } from "lucide-react";

export default function OnboardingShell({
  step,
  showBack = false,
  showSkip,
  onBack,
  onSkip,
  footer,
  children,
}: {
  step: 1 | 2 | 3 | 4;
  showBack?: boolean;
  showSkip?: boolean;
  onBack?: () => void;
  onSkip?: () => void;
  footer: React.ReactNode;
  children: React.ReactNode;
}) {
  const skipVisible = showSkip ?? Boolean(onSkip);
  return (
    <main className="au-onb">
      <div className="au-onbCard">
      <div className="au-onbTop">
        {showBack ? (
          <button type="button" onClick={onBack} className="au-onbBack" aria-label="Back">
            <ChevronLeft size={16} strokeWidth={2} />
            Back
          </button>
        ) : (
          <span className="au-onbSpacer" aria-hidden="true" />
        )}
        <span className="au-onbTopCt">Step {step} of 4</span>
        {skipVisible ? (
          <button type="button" onClick={onSkip} className="au-onbSkip">
            Skip
          </button>
        ) : (
          <span className="au-onbSpacer" aria-hidden="true" />
        )}
      </div>
      <div className="au-onbProgressRow">
        <div className="au-onbBar" aria-hidden="true">
          <div className="au-onbBarFill" style={{ transform: `scaleX(${step / 4})`, width: "100%" }} />
        </div>
        <span className="au-onbStepCount">{step}/4</span>
      </div>
      <div className="au-onbBody">{children}</div>
      <div className="au-onbFoot">{footer}</div>
      </div>
    </main>
  );
}
