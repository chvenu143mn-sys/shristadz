"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Mail, Lock, Eye, EyeOff, ChevronLeft } from "lucide-react";
import { useApp } from "@/store";
import { useToast } from "@/components/ui/Toast";
import { DiscoveryPath } from "@/components/illustrations/DiscoveryPath";
import { Turnstile } from "@/components/ui/Turnstile";
import { signInWithPassword, signInWithGoogle } from "@/lib/supabase/actions";
import { createClient } from "@/lib/supabase/client";
import { REFERRAL_CODE_KEY } from "@/components/landing/ReferralCapture";
import "@/features/auth/auth.css";

async function claimReferral() {
  try {
    const code = localStorage.getItem(REFERRAL_CODE_KEY);
    if (!code || code.length < 4) return;
    const supabase = createClient();
    const { data } = await supabase.rpc("claim_referral", { p_ref_code: code });
    if ((data as { ok?: boolean } | null)?.ok) localStorage.removeItem(REFERRAL_CODE_KEY);
  } catch {}
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function LoginPage() {
  return (
    <Suspense fallback={<LoginFallback />}>
      <LoginForm />
    </Suspense>
  );
}

function LoginFallback() {
  return (
    <main className="au-root">
      <div className="au-outer">
        <div className="au-shell">
          <div className="au-hero">
            <DiscoveryPath size={240} animate={false} />
          </div>
          <div className="au-header">
            <h1 className="au-title">Welcome back</h1>
            <p className="au-sub">Sign in to save videos, follow creators, and shop.</p>
          </div>
        </div>
      </div>
    </main>
  );
}

function LoginForm() {
  const [showPw, setShowPw] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ email?: string; password?: string; form?: string }>({});
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const router = useRouter();
  const searchParams = useSearchParams();
  const { signIn, continueAsGuest } = useApp();
  const { toast } = useToast();

  const rawRedirect = searchParams.get("redirect") ?? "/feed";
  const redirect = rawRedirect.startsWith("/") && !rawRedirect.startsWith("//") ? rawRedirect : "/feed";

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: { email?: string; password?: string } = {};
    if (!email.trim()) next.email = "Enter your email address.";
    else if (!EMAIL_RE.test(email.trim())) next.email = "That doesn't look like a valid email address.";
    if (!password) next.password = "Enter your password.";
    setErrors(next);
    if (next.email || next.password) return;
    setLoading(true);
    const fd = new FormData();
    fd.set("email", email.trim());
    fd.set("password", password);
    fd.set("turnstileToken", turnstileToken ?? "");
    const result = await signInWithPassword({}, fd);
    setLoading(false);
    if (result?.error) {
      setErrors({ form: result.error });
      return;
    }
    if (result?.success) {
      signIn(email.split("@")[0]);
      void claimReferral();
      toast("Welcome back");
      router.replace(redirect);
    }
  };

  const google = async () => {
    setGoogleLoading(true);
    await signInWithGoogle(redirect);
  };

  const guest = () => {
    continueAsGuest();
    toast("Browsing as guest");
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
        <button type="button" onClick={back} aria-label="Back" className="au-backBtn">
          <ChevronLeft size={24} strokeWidth={2} />
        </button>
      </div>
      <div className="au-outer">
        <div className="au-shell">
          <div className="au-hero">
            <DiscoveryPath size={240} animate={false} />
          </div>
          <div className="au-header">
            <h1 className="au-title">Welcome back</h1>
            <p className="au-sub">Sign in to save videos, follow creators, and shop.</p>
          </div>

          <form onSubmit={submit} noValidate className="au-form">
            <Field
              icon={<Mail size={20} strokeWidth={1.75} />}
              type="email"
              placeholder="Email"
              autoComplete="email"
              value={email}
              onChange={(v) => {
                setEmail(v);
                if (errors.email) setErrors((p) => ({ ...p, email: undefined }));
              }}
              error={errors.email}
            />
            <Field
              icon={<Lock size={20} strokeWidth={1.75} />}
              type={showPw ? "text" : "password"}
              placeholder="Password"
              autoComplete="current-password"
              value={password}
              onChange={(v) => {
                setPassword(v);
                if (errors.password) setErrors((p) => ({ ...p, password: undefined }));
              }}
              error={errors.password}
              trailing={
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  aria-label={showPw ? "Hide password" : "Show password"}
                  className="au-iconBtn"
                >
                  {showPw ? <EyeOff size={20} strokeWidth={1.75} /> : <Eye size={20} strokeWidth={1.75} />}
                </button>
              }
            />

            <div className="au-linkRow">
              <Link href="/forgot-password" className="au-link au-linkMuted">
                Forgot password?
              </Link>
            </div>

            {errors.form && <p className="au-error">{errors.form}</p>}

            <Turnstile onToken={setTurnstileToken} />

            <button
              type="submit"
              disabled={loading || googleLoading}
              className="au-btn au-btn--primary au-btnCenter"
            >
              {loading ? "Signing in..." : "Sign in"}
            </button>
          </form>

          <div className="au-divider">
            <span className="au-dividerLine" />
            <span className="au-dividerText">OR</span>
            <span className="au-dividerLine" />
          </div>

          <button
            type="button"
            onClick={google}
            disabled={googleLoading || loading}
            className="au-btn au-btn--secondary au-btnCenter"
            style={{ borderRadius: "999px", gap: "10px" }}
          >
            <GoogleIcon />
            {googleLoading ? "Connecting..." : "Continue with Google"}
          </button>

          <button
            type="button"
            onClick={guest}
            className="au-btn au-btn--secondary au-btnCenter"
            style={{ marginTop: "12px", borderRadius: "999px" }}
          >
            Continue as guest
          </button>

          <div className="au-footer">
            <p className="au-footerText">
              New to Getnayi?{" "}
              <Link href="/signup" className="au-link">
                Create an account
              </Link>
            </p>
            <p className="au-legalRow">
              <Link href="/legal/terms-of-service">Terms</Link>
              <span className="au-legalDot" aria-hidden="true">
                ·
              </span>
              <Link href="/legal/privacy-policy">Privacy</Link>
              <span className="au-legalDot" aria-hidden="true">
                ·
              </span>
              <Link href="/legal/community-guidelines">Community Guidelines</Link>
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}

function Field({
  icon,
  type,
  placeholder,
  autoComplete,
  value,
  onChange,
  error,
  trailing,
}: {
  icon: React.ReactNode;
  type: string;
  placeholder: string;
  autoComplete?: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
  trailing?: React.ReactNode;
}) {
  return (
    <div className="au-field">
      <div className={error ? "au-fieldBox au-fieldBox--error" : "au-fieldBox"}>
        <span className="au-fieldIcon">{icon}</span>
        <input
          type={type}
          placeholder={placeholder}
          autoComplete={autoComplete}
          value={value}
          aria-invalid={!!error}
          spellCheck={false}
          onChange={(e) => onChange(e.target.value)}
          className="au-input"
        />
        {trailing}
      </div>
      {error && <p className="au-fieldError">{error}</p>}
    </div>
  );
}

function GoogleIcon() {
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
