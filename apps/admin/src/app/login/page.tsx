"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Field, inputClass } from "@/components/admin/form";
import { Turnstile } from "@/components/ui/Turnstile";
import { signInAsAdmin, verifyLoginOtp, type AdminAuthResult } from "@/lib/supabase/actions";

export default function AdminLoginPage() {
  const [state, formAction, pending] = useActionState<AdminAuthResult, FormData>(signInAsAdmin, {});
  const [otpState, otpAction, otpPending] = useActionState<AdminAuthResult, FormData>(verifyLoginOtp, {});
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [otpDismissed, setOtpDismissed] = useState(false);
  const showOtp = !!state.otpRequired && !otpDismissed;

  if (showOtp) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg px-4">
        <div className="w-full max-w-sm rounded-rlg border border-line bg-surface p-8">
          <div className="flex flex-col items-center pb-6">
            <span className="flex h-11 w-11 items-center justify-center rounded-rmd bg-accent text-xl font-bold text-accent-ink">G</span>
            <h1 className="pt-4 text-title font-bold text-ink">Check your email</h1>
            <p className="pt-1 text-center text-label text-ink-2">
              The human check couldn&apos;t load, so we sent a 6-digit code to {email || "your inbox"}. It expires in 5 minutes.
            </p>
          </div>
          <form action={otpAction} className="flex flex-col gap-4" noValidate>
            <input type="hidden" name="email" value={email} />
            <input type="hidden" name="password" value={password} />
            <Field label="Email code">
              <input
                type="text"
                name="otp"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="000000"
                className={inputClass}
                required
                autoFocus
              />
            </Field>
            {otpState.error && <p className="text-micro font-medium text-error">{otpState.error}</p>}
            <Button type="submit" fullWidth disabled={otpPending}>
              {otpPending ? "Checking…" : "Verify and continue"}
            </Button>
          </form>
          <button
            type="button"
            onClick={() => {
              setOtpDismissed(true);
              setCode("");
            }}
            className="pt-5 w-full text-center text-micro text-ink-3 hover:underline"
          >
            Use a different account
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-bg px-4">
      <div className="w-full max-w-sm rounded-rlg border border-line bg-surface p-8">
        <div className="flex flex-col items-center pb-6">
          <span className="flex h-11 w-11 items-center justify-center rounded-rmd bg-accent text-xl font-bold text-accent-ink">G</span>
          <h1 className="pt-4 text-title font-bold text-ink">Sign in</h1>
          <p className="pt-1 text-label text-ink-2">Restricted area</p>
        </div>
        <form action={formAction} className="flex flex-col gap-4" noValidate>
          <Field label="Email">
            <input type="email" name="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" className={inputClass} autoComplete="email" required />
          </Field>
          <Field label="Password">
            <input type="password" name="password" value={password} onChange={(e) => setPassword(e.target.value)} className={inputClass} autoComplete="current-password" required />
          </Field>
          <input type="hidden" name="turnstileToken" value={turnstileToken ?? ""} />
          <Turnstile onToken={setTurnstileToken} />
          {state.error && <p className="text-micro font-medium text-error">{state.error}</p>}
          <Button type="submit" fullWidth disabled={pending}>
            {pending ? "Signing in…" : "Sign in"}
          </Button>
        </form>
        <p className="pt-5 text-center text-micro text-ink-3">
          This area is restricted to Getnayi staff. All actions are logged.
        </p>
      </div>
    </div>
  );
}
