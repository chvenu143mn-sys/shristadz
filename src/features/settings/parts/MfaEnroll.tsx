"use client";

export function MfaEnroll({ onBeginSetup }: { onBeginSetup: () => void }) {
  return (
    <div className="pt-3">
      <p className="st-help">Two-factor authentication is not enabled on your account.</p>
      <button type="button" className="st-btn st-btn--primary mt-3" onClick={onBeginSetup}>
        Set up MFA
      </button>
    </div>
  );
}
