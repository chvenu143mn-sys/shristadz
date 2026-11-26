"use client";

import { createClient } from "@/lib/supabase/client";
import { REFERRAL_CODE_KEY } from "@/components/landing/ReferralCapture";

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function claimReferral(paramRef: string | null) {
  let code = paramRef;
  if (!code) {
    try {
      code = localStorage.getItem(REFERRAL_CODE_KEY);
    } catch {
      // No readable stored code simply means there is nothing to claim.
    }
  }
  if (!code || code.length < 4) return;
  try {
    const supabase = createClient();
    const { data } = await supabase.rpc("claim_referral", { p_ref_code: code });
    if ((data as { ok?: boolean } | null)?.ok) {
      localStorage.removeItem(REFERRAL_CODE_KEY);
    }
  } catch {
    // The claim runs after sign-in and is best-effort; a failed referral claim must never fail the login.
  }
}

import { MASK_SENSITIVE_FIELDS } from "@/lib/privacy-masking";

export function Field({
  icon,
  type,
  placeholder,
  autoComplete,
  inputMode,
  enterKeyHint,
  name,
  value,
  onChange,
  error,
  trailing,
  helper,
  helperTone,
  maxLength,
  maskSensitive,
}: {
  icon: React.ReactNode;
  type: string;
  placeholder: string;
  autoComplete?: string;
  inputMode?: "text" | "email" | "tel" | "numeric" | "url";
  enterKeyHint?: "enter" | "done" | "go" | "next" | "search" | "send";
  name?: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
  trailing?: React.ReactNode;
  helper?: string;
  helperTone?: "ok" | "danger";
  maxLength?: number;
  /** Apply session-replay masking attrs (PostHog + Clarity) to this field. */
  maskSensitive?: boolean;
}) {
  const errorId = error ? `au-field-error-${placeholder}` : undefined;
  const helperId = helper && !error ? `au-field-helper-${placeholder}` : undefined;
  const describedBy = [errorId, helperId].filter(Boolean).join(" ") || undefined;
  const fieldId = `au-field-${name ?? placeholder}`;
  return (
    <div className="au-field">
      <label className="sr-only" htmlFor={fieldId}>{placeholder}</label>
      <div className={error ? "au-fieldBox au-fieldBox--error" : "au-fieldBox"}>
        <span className="au-fieldIcon" aria-hidden="true">{icon}</span>
        <input
          id={fieldId}
          type={type}
          placeholder={placeholder}
          autoComplete={autoComplete}
          inputMode={inputMode}
          enterKeyHint={enterKeyHint}
          autoCapitalize={type === "email" ? "none" : undefined}
          autoCorrect={type === "email" ? "off" : undefined}
          name={name}
          value={value}
          aria-invalid={!!error}
          aria-describedby={describedBy}
          spellCheck={false}
          maxLength={maxLength}
          {...(maskSensitive ? MASK_SENSITIVE_FIELDS : {})}
          onChange={(e) => onChange(e.target.value)}
          className="au-input"
        />
        {trailing}
      </div>
      {error && (
        <p id={errorId} className="au-fieldError" role="alert">
          {error}
        </p>
      )}
      {helper && !error && (
        <p
          id={helperId}
          className={
            helperTone === "ok"
              ? "au-fieldHelper au-fieldHelper--ok"
              : helperTone === "danger"
                ? "au-fieldHelper au-fieldHelper--danger"
                : "au-fieldHelper"
          }
        >
          {helper}
        </p>
      )}
    </div>
  );
}

export function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62Z"
      />
      <path
        fill="#34A853"
        d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18Z"
      />
      <path
        fill="#FBBC05"
        d="M3.97 10.72a5.41 5.41 0 0 1 0-3.44V4.95H.96a9 9 0 0 0 0 8.1l3.01-2.33Z"
      />
      <path
        fill="#EA4335"
        d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.59C13.47.9 11.43 0 9 0A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58Z"
      />
    </svg>
  );
}

/**
 * The Getnayi wordmark lockup (letters only, no mark alongside it). Uses the
 * tight asset whose viewBox matches the letter bounding box, so the height you
 * set is the height you get.
 */
export function AuthBrand({ height = 26 }: { height?: number }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img loading="lazy" decoding="async" src="/brand/getnayi-wordmark-tight.svg"
      alt="Getnayi"
      className="au-brandWordmark"
      style={{ height }}
    />
  );
}
