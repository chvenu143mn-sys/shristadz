"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { resendVerificationEmail } from "@/lib/supabase/actions";
import { MASK_SENSITIVE_FIELDS } from "@/lib/privacy-masking";

const RESEND_COOLDOWN_SECONDS = 60;

type ResendState =
  | { kind: "idle" }
  | { kind: "sending" }
  | { kind: "success"; email: string }
  | { kind: "error"; message: string };

/**
 * Resend the signup confirmation link. Mirrors GoTrue's anti-enumeration
 * behavior (same answer whether or not the address has an account), but never
 * fakes success: only an accepted request moves to the success state, and
 * network/provider errors are surfaced as errors.
 */
export function VerifyEmailResend({ initialEmail }: { initialEmail?: string }) {
  const prefilled =
    initialEmail ??
    (typeof window !== "undefined"
      ? new URLSearchParams(window.location.search).get("email") ?? ""
      : "");
  const [email, setEmail] = useState(prefilled);
  const [state, setState] = useState<ResendState>({ kind: "idle" });
  const [cooldown, setCooldown] = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setInterval(() => {
      setCooldown((v) => {
        if (v <= 1) {
          clearInterval(id);
          return 0;
        }
        return v - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [cooldown > 0]);

  useEffect(() => () => {
    if (timerRef.current) clearInterval(timerRef.current);
  }, []);

  const submit = useCallback(
    async (e: FormEvent) => {
      e.preventDefault();
      if (state.kind === "sending" || cooldown > 0) return;
      const target = email.trim();
      if (!target) {
        setState({ kind: "error", message: "Enter your email address." });
        return;
      }
      setState({ kind: "sending" });
      const fd = new FormData();
      fd.set("email", target);
      const result = await resendVerificationEmail({}, fd);
      if (result.success) {
        setState({ kind: "success", email: target });
        setCooldown(RESEND_COOLDOWN_SECONDS);
      } else {
        setState({ kind: "error", message: result.error ?? "Unable to send verification email. Please try again." });
      }
    },
    [email, state.kind, cooldown]
  );

  if (state.kind === "success") {
    return (
      <div className="au-verifyResend" role="status" aria-live="polite">
        <p className="au-verifySuccess">
          Verification email sent successfully. Please check {state.email} (including spam/junk) for the link.
        </p>
        <p className="au-verifySub">
          {cooldown > 0
            ? `You can request another email in ${cooldown}s.`
            : "Didn't receive it? Use the button below to resend."}
        </p>
        <button
          type="button"
          className="au-btn au-btn--secondary"
          disabled={cooldown > 0}
          onClick={() => setState({ kind: "idle" })}
        >
          {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend verification email"}
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="au-verifyResend" noValidate>
      <input
        type="email"
        inputMode="email"
        autoComplete="email"
        placeholder="Email address"
        aria-label="Email address"
        className="au-input"
        value={email}
        onChange={(e) => {
          setEmail(e.target.value);
          if (state.kind === "error") setState({ kind: "idle" });
        }}
        disabled={state.kind === "sending"}
        required
        {...MASK_SENSITIVE_FIELDS}
      />
      <button type="submit" className="au-btn au-btn--secondary" disabled={state.kind === "sending" || cooldown > 0}>
        {state.kind === "sending" ? "Sending..." : cooldown > 0 ? `Resend in ${cooldown}s` : "Resend verification email"}
      </button>
      {state.kind === "error" && (
        <p className="au-fieldError" role="alert">
          {state.message}
        </p>
      )}
    </form>
  );
}
