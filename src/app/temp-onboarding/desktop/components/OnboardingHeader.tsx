"use client";

import React from "react";
import { ChevronLeft } from "lucide-react";

export default function OnboardingHeader({
  stepNumber,
  totalSteps = 4,
  title,
  showBack,
  showSkip,
  onBack,
  onSkip,
}: {
  stepNumber: number;
  totalSteps?: number;
  title: string;
  showBack: boolean;
  showSkip: boolean;
  onBack: () => void;
  onSkip: () => void;
}) {
  return (
    <header className="tob-header">
      <div className="tob-header-row">
        <div style={{ minWidth: 80, display: "flex", justifyContent: "flex-start" }}>
          {showBack && (
            <button type="button" className="tob-back-btn" onClick={onBack} aria-label="Go back">
              <ChevronLeft size={16} strokeWidth={2.4} />
              <span>Back</span>
            </button>
          )}
        </div>

        <span className="tob-step-label">
          Step {stepNumber} of {totalSteps} · {title}
        </span>

        <div style={{ minWidth: 80, display: "flex", justifyContent: "flex-end" }}>
          {showSkip && (
            <button type="button" className="tob-skip-btn" onClick={onSkip}>
              Skip
            </button>
          )}
        </div>
      </div>

      <div className="tob-progress-track" aria-hidden="true">
        {Array.from({ length: totalSteps }).map((_, i) => {
          const isDone = i + 1 < stepNumber;
          const isCurrent = i + 1 === stepNumber;
          return (
            <div
              key={i}
              className={`tob-progress-segment ${isCurrent || isDone ? "tob-progress-segment--active" : ""}`}
            >
              <div
                className="tob-progress-fill"
                style={{
                  transform: `scaleX(${isDone || isCurrent ? 1 : 0})`,
                  width: "100%",
                  opacity: isDone ? 0.6 : isCurrent ? 1 : 0,
                }}
              />
            </div>
          );
        })}
      </div>
    </header>
  );
}
