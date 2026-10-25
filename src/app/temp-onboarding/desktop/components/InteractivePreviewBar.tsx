"use client";

import React from "react";
import { Sparkles, RotateCcw, Wand2, ShieldCheck, CheckCircle } from "lucide-react";
import type { StepKey } from "../../types";

const STEPS: { key: StepKey; num: number; label: string }[] = [
  { key: "welcome", num: 1, label: "Welcome" },
  { key: "interests", num: 2, label: "Interests" },
  { key: "identity", num: 3, label: "Identity" },
  { key: "intent", num: 4, label: "Mode" },
  { key: "ready", num: 5, label: "Launch" },
];

export default function InteractivePreviewBar({
  currentStep,
  onSelectStep,
  onReset,
  onAutofill,
  isLiveApi,
  onToggleLiveApi,
}: {
  currentStep: StepKey;
  onSelectStep: (step: StepKey) => void;
  onReset: () => void;
  onAutofill: () => void;
  isLiveApi: boolean;
  onToggleLiveApi: () => void;
}) {
  return (
    <aside className="tob-toolbar" aria-label="Reviewer Controls">
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <span className="tob-toolbar-tag">
          <Sparkles size={12} strokeWidth={2.5} />
          <span>PREVIEW SANDBOX</span>
        </span>
        <span style={{ color: "rgba(255,255,255,0.4)", fontSize: 11, display: "inline-block" }}>
          (Draft UI/UX · Main flow untouched)
        </span>
      </div>

      <nav className="tob-toolbar-steps" aria-label="Direct Step Navigation">
        {STEPS.map((s) => {
          const isActive = currentStep === s.key;
          return (
            <button
              key={s.key}
              type="button"
              className={`tob-step-pill ${isActive ? "tob-step-pill--active" : ""}`}
              onClick={() => onSelectStep(s.key)}
            >
              {s.num}. {s.label}
            </button>
          );
        })}
      </nav>

      <div className="tob-toolbar-actions">
        <button
          type="button"
          className="tob-btn-ghost"
          onClick={onAutofill}
          title="Autofill realistic sample data"
        >
          <Wand2 size={12} />
          <span>Quick Fill</span>
        </button>
        <button
          type="button"
          className="tob-btn-ghost"
          onClick={onReset}
          title="Reset onboarding form"
        >
          <RotateCcw size={12} />
          <span>Reset</span>
        </button>
        <button
          type="button"
          className="tob-btn-ghost"
          onClick={onToggleLiveApi}
          style={{
            borderColor: isLiveApi ? "rgba(48,164,108,0.5)" : "rgba(255,255,255,0.12)",
            color: isLiveApi ? "#4ade80" : "rgba(255,255,255,0.7)",
          }}
          title="Toggle live API checking vs client mock"
        >
          {isLiveApi ? <CheckCircle size={12} /> : <ShieldCheck size={12} />}
          <span>{isLiveApi ? "Live API" : "Simulated"}</span>
        </button>
      </div>
    </aside>
  );
}
