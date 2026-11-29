"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Mail, Lock, Eye, EyeOff, ChevronLeft } from "lucide-react";
import { useApp } from "@/store";
import { useToast } from "@/lib/ui/Toast";
import { Turnstile } from "@/lib/ui/Turnstile";
import { signInWithPassword, signInWithGoogle, verifyLoginOtp } from "@/lib/supabase/actions";
import { resolvePostAuthDestination } from "@/lib/supabase/flow-actions";
import { isSafeRedirectPath } from "@/lib/redirect";
import { claimReferral, EMAIL_RE, Field, GoogleIcon, AuthBrand } from "@/features/auth/AuthShared";

import { AuthFooter } from "@/components/auth/AuthFooter";
import { useContent } from "@/lib/use-content";

export function LoginForm() {
  const [showPw, setShowPw] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ email?: string; password?: string; form?: string }>({});
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [otpStep, setOtpStep] = useState(false);
  const [otp, setOtp] = useState("");
  const [otpLoading, setOtpLoading] = useState(false);
  const router = useRouter();
  const searchParams = useSearchParams();
  const { signIn, continueAsGuest } = useApp();
  const { toast } = useToast();
  const { entries: t } = useContent({
    "auth.login.title": "Welcome back",
    "auth.login.subtitle": "Sign in to save videos, follow creators, and shop.",
    "auth.login.subtitle_delete": "Sign in to verify your identity and manage account deletion.",
    "auth.email_placeholder": "Email",
    "auth.password_placeholder": "Password",
    "auth.show_password": "Show password",
    "auth.hide_password": "Hide password",
    "auth.forgot_link": "Forgot password?",
    "auth.login.sign_in": "Sign in",
    "auth.login.or_continue": "or continue with",
    "auth.google_continue": "Continue with Google",
    "auth.login.guest": "Continue as guest",
    "auth.back_label": "Back",
    "auth.error.email_required": "Enter your email address.",
    "auth.error.email_invalid": "That doesn't look like a valid email address.",
    "auth.error.password_required": "Enter your password.",
    "auth.error.otp_format": "Enter the 6-digit code from your email.",
    "auth.otp.body": "The automated security check couldn't load, so we emailed a 6-digit code to {email}. It expires in 5 minutes.",
    "auth.otp.inbox": "your inbox",
    "auth.toast.email_verified": "Email verified - sign in to continue.",
    "auth.toast.otp_sent": "Check your email for a sign-in code",
    "auth.toast.verify": "Verify it's you to continue",
    "auth.toast.welcome_back": "Welcome back",
    "auth.toast.guest": "Browsing as guest",
  });

  const rawRedirect = searchParams.get("redirect") ?? searchParams.get("next") ?? "/feed";
  const redirect = isSafeRedirectPath(rawRedirect) ? rawRedirect : "/feed";
  const deleteIntent = searchParams.get("intent") === "delete";

  useEffect(() => {
    const error = searchParams.get("error");
    if (error === "mfa_expired") {
      setErrors({ form: "That verification timed out. Sign in again to continue." });
    } else if (error === "rate") {
      setErrors({ form: "Too many attempts. Please wait a minute and try again." });
    } else if (error === "google") {
      setErrors({ form: "Google sign-in didn't complete. Please try again." });
    } else if (searchParams.get("message") === "password-updated-sign-in") {
      setErrors({ form: "Password updated - sign in with your new password." });
    }
    if (searchParams.get("verified") === "1") {
      toast(t["auth.toast.email_verified"]);
    }
  }, [searchParams, toast]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: { email?: string; password?: string } = {};
    if (!email.trim()) next.email = t["auth.error.email_required"];
    else if (!EMAIL_RE.test(email.trim())) next.email = t["auth.error.email_invalid"];
    if (!password) next.password = t["auth.error.password_required"];
    setErrors(next);
    if (next.email || next.password) return;
    setLoading(true);
    const fd = new FormData();
    fd.set("email", email.trim());
    fd.set("password", password);
    fd.set("turnstileToken", turnstileToken ?? "");
    let result: Awaited<ReturnType<typeof signInWithPassword>>;
    try {
      result = await signInWithPassword({}, fd);
    } catch {
      setErrors({ form: "Network error - check your connection and try again." });
      return;
    } finally {
      setLoading(false);
    }
    if (result?.error) {
      setErrors({ form: result.error });
      return;
    }
    if (result?.otpRequired) {
      // Human check unavailable in this browser (blocked challenge CDN) and
      // the password was correct - a code is on its way to the inbox.
      setOtpStep(true);
      setOtp("");
      toast(t["auth.toast.otp_sent"]);
      return;
    }
    if (result?.success) {
      if (result.mfaRequired) {
        // Never sign the client store in before the second factor clears; the
        // challenge page owns the hand-off. Carry the original destination so
        // the user still lands where they were headed after verifying.
        toast(t["auth.toast.verify"]);
        router.replace(`/login/mfa?redirect=${encodeURIComponent(redirect)}`);
        return;
      }
      signIn(email.split("@")[0]);
      void claimReferral(null);
      toast(t["auth.toast.welcome_back"]);
      // The destination is decided by authoritative server state, never by the
      // local `onboarded` flag (which is what forced re-onboarding on a fresh
      // browser and caused the duplicate login screens).
      const destination = await resolvePostAuthDestination(redirect);
      router.replace(destination);
      router.refresh();
    }
  };

  const submitOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(otp.trim())) {
      setErrors({ form: t["auth.error.otp_format"] });
      return;
    }
    setOtpLoading(true);
    const fd = new FormData();
    fd.set("email", email.trim());
    fd.set("password", password);
    fd.set("otp", otp.trim());
    let result: Awaited<ReturnType<typeof verifyLoginOtp>>;
    try {
      result = await verifyLoginOtp({}, fd);
    } catch {
      setErrors({ form: "Network error - check your connection and try again." });
      return;
    } finally {
      setOtpLoading(false);
    }
    if (result?.error) {
      setErrors({ form: result.error });
      return;
    }
    if (result?.success) {
      if (result.mfaRequired) {
        toast(t["auth.toast.verify"]);
        router.replace(`/login/mfa?redirect=${encodeURIComponent(redirect)}`);
        return;
      }
      signIn(email.split("@")[0]);
      void claimReferral(null);
      toast(t["auth.toast.welcome_back"]);
      const destination = await resolvePostAuthDestination(redirect);
      router.replace(destination);
      router.refresh();
    }
  };

  const google = async () => {
    setGoogleLoading(true);
    try {
      await signInWithGoogle(redirect);
    } finally {
      setGoogleLoading(false);
    }
  };

  const guest = () => {
    continueAsGuest();
    toast(t["auth.toast.guest"]);
    router.replace("/feed");
  };

  const back = () => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
    } else {
      router.push("/");
    }
  };

  return (
    <main className="au-root">
      <div className="au-backRow">
        <button type="button" onClick={back} aria-label={t["auth.back_label"]} className="au-backBtn">
          <ChevronLeft size={22} strokeWidth={2} />
        </button>
      </div>
      <div className="au-outer">
        <div className="au-shell">
          <div className="au-header">
            <AuthBrand />
            <h1 className="au-title">{t["auth.login.title"]}</h1>
            <p className="au-sub">
              {deleteIntent ? t["auth.login.subtitle_delete"] : t["auth.login.subtitle"]}
            </p>
          </div>

          <form onSubmit={submit} noValidate className="au-form">
            <Field
              icon={<Mail size={20} strokeWidth={1.75} />}
              type="email"
              placeholder={t["auth.email_placeholder"]}
              autoComplete="email"
              inputMode="email"
              enterKeyHint="go"
              name="email"
              value={email}
              onChange={(v) => {
                setEmail(v);
                if (errors.email) setErrors((p) => ({ ...p, email: undefined }));
              }}
              error={errors.email}
              maskSensitive
            />
            <Field
              icon={<Lock size={20} strokeWidth={1.75} />}
              type={showPw ? "text" : "password"}
              placeholder={t["auth.password_placeholder"]}
              autoComplete="current-password"
              name="password"
              value={password}
              onChange={(v) => {
                setPassword(v);
                if (errors.password) setErrors((p) => ({ ...p, password: undefined }));
              }}
              error={errors.password}
              maskSensitive
              trailing={
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  aria-label={showPw ? t["auth.hide_password"] : t["auth.show_password"]}
                  className="au-iconBtn"
                >
                  {showPw ? <EyeOff size={20} strokeWidth={1.75} /> : <Eye size={20} strokeWidth={1.75} />}
                </button>
              }
            />

            <div className="au-linkRow">
              <Link href="/forgot-password" className="au-link au-linkMuted">
                {t["auth.forgot_link"]}
              </Link>
            </div>

            {errors.form && <p className="au-error" role="alert">{errors.form}</p>}

            <Turnstile onToken={setTurnstileToken} />

            <button
              type="submit"
              disabled={loading || googleLoading || otpStep}
              className="au-btn au-btn--primary au-btnCenter"
            >
              {loading ? "Signing in..." : t["auth.login.sign_in"]}
            </button>
          </form>

          {otpStep && (
            <form onSubmit={submitOtp} noValidate className="au-form" style={{ marginTop: 16 }}>
              <p className="au-sub" role="status">
                {t["auth.otp.body"].replace("{email}", email.trim() || t["auth.otp.inbox"])}
              </p>
              <Field
                icon={<Mail size={20} strokeWidth={1.75} />}
                type="text"
                placeholder="6-digit code"
                autoComplete="one-time-code"
                name="otp"
                value={otp}
                onChange={(v) => setOtp(v.replace(/\D/g, "").slice(0, 6))}
                maskSensitive
              />
              {errors.form && <p className="au-error" role="alert">{errors.form}</p>}
              <button
                type="submit"
                disabled={otpLoading}
                className="au-btn au-btn--primary au-btnCenter"
              >
                {otpLoading ? "Checking..." : "Verify code"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setOtpStep(false);
                  setOtp("");
                  setErrors({});
                }}
                className="au-link au-linkMuted"
              >
                Back to password
              </button>
            </form>
          )}

          <div className="au-divider">
            <span className="au-dividerLine" />
            <span className="au-dividerText">{t["auth.login.or_continue"]}</span>
            <span className="au-dividerLine" />
          </div>

          <button
            type="button"
            onClick={google}
            disabled={googleLoading || loading}
            className="au-btn au-btn--secondary au-btnCenter"
            style={{ gap: "10px" }}
          >
            <GoogleIcon />
            {googleLoading ? "Connecting..." : t["auth.google_continue"]}
          </button>

          <div style={{ display: "flex", justifyContent: "center", marginTop: 16 }}>
            <button type="button" onClick={guest} className="au-link au-linkMuted">
              {t["auth.login.guest"]}
            </button>
          </div>

          <AuthFooter mode="login" />
        </div>
      </div>
    </main>
  );
}
