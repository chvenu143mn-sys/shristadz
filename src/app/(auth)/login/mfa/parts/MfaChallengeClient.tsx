"use client";

import { useActionState, useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, ChevronLeft } from "lucide-react";
import { useToast } from "@/lib/ui/Toast";
import { MASK_SENSITIVE_FIELDS } from "@/lib/privacy-masking";
import {
  abandonMfaChallenge,
  sendEmailMfaCode,
  verifyMfaChallenge,
} from "@/lib/supabase/mfa-actions";
import type { AuthResult } from "@/lib/supabase/actions";
import { resetAnalytics } from "@/services/analytics";
import { invalidateFlowRole } from "@/lib/flow/client-role";
import { AuthBrand } from "@/features/auth/AuthShared";
import "@/features/auth/auth.css";

const RESEND_COOLDOWN_SECONDS = 60;
const RECOVERY_MAX_LENGTH = 24;
const OTP_LENGTH = 6;
const AUTO_SEND_LOCK_MS = 600_000;
const LAST_SENT_KEY = "getnayi-mfa-last-sent";

function readLastSent(): number {
  try {
    return Number(sessionStorage.getItem(LAST_SENT_KEY) || 0);
  } catch {
    return 0;
  }
}

function recordLastSent(): void {
  try {
    sessionStorage.setItem(LAST_SENT_KEY, String(Date.now()));
  } catch {
    return;
  }
}

export function MfaChallengeClient({
  redirectTo,
  emailEnabled,
  totpEnabled,
  email,
}: {
  redirectTo: string;
  emailEnabled: boolean;
  totpEnabled: boolean;
  email: string | null;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [code, setCode] = useState("");
  const [sending, setSending] = useState(emailEnabled);
  const [sent, setSent] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [focused, setFocused] = useState(false);
  const [errorMode, setErrorMode] = useState<"otp" | "recovery" | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const [state, formAction, pending] = useActionState<AuthResult, FormData>(
    async (_prev, formData) => {
      setErrorMode(recoveryMode ? "recovery" : "otp");
      try {
        const result = await verifyMfaChallenge(_prev, formData);
        if (result?.signedOut) {
          router.replace("/login");
        } else if (result?.success) {
          toast("You're verified");
          router.replace(result.redirectTo ?? redirectTo);
          router.refresh();
        }
        return result;
      } catch {
        return { error: "Something went wrong. Try again." };
      }
    },
    {}
  );

  const sendCode = useCallback(async () => {
    setSending(true);
    try {
      const result = await sendEmailMfaCode();
      if (result?.signedOut) {
        router.replace("/login");
        return;
      }
      if (result?.error) {
        toast(result.error);
        if (result.cooldown) {
          setSent(true);
          setCooldown(RESEND_COOLDOWN_SECONDS);
        }
        return;
      }
      setSent(true);
      setCooldown(RESEND_COOLDOWN_SECONDS);
      recordLastSent();
      toast("Code sent - check your email");
    } catch {
      toast("Something went wrong. Try again.");
    } finally {
      setSending(false);
    }
  }, [router, toast]);

  const signOut = useCallback(async () => {
    invalidateFlowRole();
    resetAnalytics();
    await abandonMfaChallenge().catch(() => undefined);
    router.replace("/login");
    router.refresh();
  }, [router]);

  const autoSent = useRef(false);
  useEffect(() => {
    if (!emailEnabled || autoSent.current) return;
    autoSent.current = true;
    const age = Date.now() - readLastSent();
    if (age < AUTO_SEND_LOCK_MS) {
      setSent(true);
      const remaining = Math.ceil(Math.max(0, RESEND_COOLDOWN_SECONDS * 1000 - age) / 1000);
      setCooldown(Math.min(remaining, RESEND_COOLDOWN_SECONDS));
      setSending(false);
      return;
    }
    void sendCode();
  }, [emailEnabled, sendCode]);

  const cooldownActive = cooldown > 0;
  useEffect(() => {
    if (!cooldownActive) return;
    const timer = setInterval(() => setCooldown((c) => (c <= 1 ? 0 : c - 1)), 1000);
    return () => clearInterval(timer);
  }, [cooldownActive]);

  useEffect(() => {
    inputRef.current?.focus();
  }, [recoveryMode]);

  const emailOnly = emailEnabled && !totpEnabled;
  const heading = emailOnly ? "Check your email" : "Two-step verification";
  const sub = recoveryMode ? (
    "Enter one of your saved recovery codes to sign in."
  ) : emailOnly ? (
    email ? (
      <>
        Enter the 6-digit code we sent to{" "}
        <span className="au-otpEmail">{email}</span>.
      </>
    ) : (
      "Enter the 6-digit code we sent to your email."
    )
  ) : emailEnabled ? (
    "Enter the 6-digit code from your security app, or the one we emailed you."
  ) : (
    "Enter the 6-digit code from your security app."
  );

  const onCodeChange = (value: string) => {
    if (recoveryMode) {
      setCode(value.replace(/[^\w-]/g, "").slice(0, RECOVERY_MAX_LENGTH));
    } else {
      setCode(value.replace(/\D/g, "").slice(0, OTP_LENGTH));
    }
  };

  const activeCell = focused && !recoveryMode ? Math.min(code.length, OTP_LENGTH - 1) : -1;

  return (
    <main className="au-root">
      <div className="au-outer">
        <div className="au-shell au-otpShell">
          <div className="au-header">
            <AuthBrand />
            <h1 className="au-title">{heading}</h1>
            <p className="au-sub">{sub}</p>
          </div>

          <form action={formAction} noValidate className="au-form">
            <input type="hidden" name="redirect" value={redirectTo} />
            <input type="hidden" name="code" value={code} />

            {recoveryMode ? (
              <div className="au-fieldBox">
                <span className="au-fieldIcon" aria-hidden="true">
                  <KeyRound size={20} strokeWidth={1.75} />
                </span>
                <input
                  ref={inputRef}
                  className="au-input"
                  type="text"
                  inputMode="text"
                  autoComplete="off"
                  autoCapitalize="off"
                  autoCorrect="off"
                  spellCheck={false}
                  maxLength={RECOVERY_MAX_LENGTH}
                  placeholder="Backup code"
                  aria-label="Recovery code"
                  value={code}
                  onChange={(e) => onCodeChange(e.target.value)}
                  {...MASK_SENSITIVE_FIELDS}
                />
              </div>
            ) : (
              <div className="au-otpGroup">
                <div className="au-otpCells" aria-hidden="true">
                  {Array.from({ length: OTP_LENGTH }, (_, i) => (
                    <span
                      key={i}
                      className={
                        "au-otpCell" +
                        (i < code.length ? " au-otpCell--filled" : "") +
                        (i === activeCell ? " au-otpCell--active" : "")
                      }
                    >
                      {code[i] ?? ""}
                    </span>
                  ))}
                </div>
                <input
                  ref={inputRef}
                  className="au-otpInput"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={OTP_LENGTH}
                  aria-label="Verification code"
                  value={code}
                  onChange={(e) => onCodeChange(e.target.value)}
                  onFocus={() => setFocused(true)}
                  onBlur={() => setFocused(false)}
                  {...MASK_SENSITIVE_FIELDS}
                />
              </div>
            )}

            {state?.error && errorMode === (recoveryMode ? "recovery" : "otp") && (
              <p className="au-error" role="alert">
                {state.error}
              </p>
            )}

            <button
              type="submit"
              disabled={pending || code.length < OTP_LENGTH}
              className="au-btn au-btn--primary au-btnCenter"
            >
              {pending ? "Verifying..." : "Verify and continue"}
            </button>
          </form>

          {emailEnabled && (
            <p className="au-otpMeta">
              {sending ? (
                <span>Sending your code…</span>
              ) : !sent ? (
                <button type="button" className="au-otpResend" onClick={() => void sendCode()}>
                  Email me a code
                </button>
              ) : cooldown > 0 ? (
                <span>
                  Resend code in <span className="au-otpCount">{cooldown}s</span>
                </span>
              ) : (
                <>
                  <span>Didn&rsquo;t get the code?</span>
                  <button type="button" className="au-otpResend" onClick={() => void sendCode()}>
                    Resend code
                  </button>
                </>
              )}
            </p>
          )}

          <div className="au-otpAltRow">
            <button
              type="button"
              className="au-link au-linkMuted"
              onClick={() => {
                setRecoveryMode((v) => !v);
                setCode("");
                setErrorMode(null);
              }}
            >
              {recoveryMode ? "Use a 6-digit code instead" : "Use a backup code"}
            </button>
          </div>

          <div className="au-otpAltRow au-otpAltRow--tight">
            <button
              type="button"
              onClick={signOut}
              className="au-link au-linkMuted au-otpBackBtn"
            >
              <ChevronLeft size={16} strokeWidth={2} />
              Use a different account
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}
