"use client";

import { useActionState, useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, Mail, ShieldCheck, ChevronLeft } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { Field } from "@/features/auth/AuthShared";
import {
  abandonMfaChallenge,
  sendEmailMfaCode,
  verifyMfaChallenge,
} from "@/lib/supabase/mfa-actions";
import type { AuthResult } from "@/lib/supabase/actions";
import "@/features/auth/auth.css";

export function MfaChallengeClient({
  redirectTo,
  emailEnabled,
  totpEnabled,
}: {
  redirectTo: string;
  emailEnabled: boolean;
  totpEnabled: boolean;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [code, setCode] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  const [state, formAction, pending] = useActionState<AuthResult, FormData>(
    async (_prev, formData) => {
      const result = await verifyMfaChallenge(_prev, formData);
      if (result?.signedOut) {
        router.replace("/login");
      } else if (result?.success) {
        toast("You're verified");
        router.replace(result.redirectTo ?? redirectTo);
        router.refresh();
      }
      return result;
    },
    {}
  );

  const sendCode = useCallback(async () => {
    setSending(true);
    const result = await sendEmailMfaCode();
    setSending(false);
    if (result?.signedOut) {
      router.replace("/login");
      return;
    }
    if (result?.error) {
      toast(result.error);
      return;
    }
    setSent(true);
    toast("Code sent — check your email");
  }, [router, toast]);

  const signOut = useCallback(async () => {
    await abandonMfaChallenge();
    router.replace("/login");
    router.refresh();
  }, [router]);

  // Send the first code automatically so the page is actionable on arrival.
  // The ref guard keeps StrictMode's double-invoke (and re-renders) from
  // spending two sends against the rate limit.
  const autoSent = useRef(false);
  useEffect(() => {
    if (!emailEnabled || autoSent.current) return;
    autoSent.current = true;
    void sendCode();
  }, [emailEnabled, sendCode]);

  const heading = emailEnabled && !totpEnabled ? "Enter your email code" : "Two-step verification";
  const sub = emailEnabled
    ? sent
      ? "Confirm the 6-digit code we just sent to your email, or enter a recovery code."
      : "We'll email you a 6-digit code to confirm it's you."
    : "Enter the 6-digit code from your authenticator app, or a recovery code.";

  return (
    <main className="au-root">
      <div className="au-outer">
        <div className="au-shell">
          <div className="au-header">
            <span className="au-verifyBadge" aria-hidden="true">
              <ShieldCheck size={30} strokeWidth={1.75} />
            </span>
            <h1 className="au-title">{heading}</h1>
            <p className="au-sub">{sub}</p>
          </div>

          <form action={formAction} noValidate className="au-form">
            <input type="hidden" name="redirect" value={redirectTo} />
            <Field
              icon={<KeyRound size={20} strokeWidth={1.75} />}
              type="text"
              placeholder="Verification code"
              autoComplete="one-time-code"
              value={code}
              onChange={setCode}
            />
            <input type="hidden" name="code" value={code} />
            {state?.error && <p className="au-error" role="alert">{state.error}</p>}

            <button
              type="submit"
              disabled={pending || code.trim().length < 6}
              className="au-btn au-btn--primary au-btnCenter"
            >
              {pending ? "Verifying..." : "Verify and continue"}
            </button>
          </form>

          {emailEnabled && (
            <button
              type="button"
              onClick={sendCode}
              disabled={sending}
              className="au-btn au-btn--secondary au-btnCenter"
              style={{ gap: "10px" }}
            >
              <Mail size={18} strokeWidth={1.75} />
              {sending ? "Sending..." : sent ? "Resend code" : "Email me a code"}
            </button>
          )}

          <div style={{ display: "flex", justifyContent: "center", marginTop: 16 }}>
            <button type="button" onClick={signOut} className="au-link au-linkMuted" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <ChevronLeft size={16} strokeWidth={2} />
              Use a different account
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}