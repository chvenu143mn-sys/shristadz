"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { User, Mail, Lock, Eye, EyeOff, Check, ChevronLeft } from "lucide-react";
import { useApp } from "@/store";
import { useToast } from "@/components/ui/Toast";
import { DiscoveryPath } from "@/components/illustrations/DiscoveryPath";
import { Turnstile } from "@/components/ui/Turnstile";
import { signUpWithPassword, resetPassword, signInWithGoogle } from "@/lib/supabase/actions";
import { createClient } from "@/lib/supabase/client";
import { REFERRAL_CODE_KEY } from "@/components/landing/ReferralCapture";
import "@/features/auth/auth.css";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function claimReferral(paramRef: string | null) {
  let code = paramRef;
  if (!code) {
    try {
      code = localStorage.getItem(REFERRAL_CODE_KEY);
    } catch {}
  }
  if (!code || code.length < 4) return;
  try {
    const supabase = createClient();
    const { data } = await supabase.rpc("claim_referral", { p_ref_code: code });
    if ((data as { ok?: boolean } | null)?.ok) {
      localStorage.removeItem(REFERRAL_CODE_KEY);
    }
  } catch {}
}

type Mode = "create" | "forgot";

export default function SignupPage() {
  return (
    <Suspense>
      <SignupPageInner />
    </Suspense>
  );
}

function SignupPageInner() {
  const params = useSearchParams();
  const [mode, setMode] = useState<Mode>(params.get("mode") === "forgot" ? "forgot" : "create");

  return mode === "create" ? (
    <CreateAccount onForgot={() => setMode("forgot")} />
  ) : (
    <ForgotPassword onBack={() => setMode("create")} />
  );
}

function CreateAccount({ onForgot }: { onForgot: () => void }) {
  const params = useSearchParams();
  const refParam = params.get("ref");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [terms, setTerms] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [errors, setErrors] = useState<{
    name?: string;
    email?: string;
    password?: string;
    confirm?: string;
    terms?: string;
    form?: string;
  }>({});
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const router = useRouter();
  const { signIn } = useApp();
  const { toast } = useToast();

  const clearError = (key: keyof typeof errors) =>
    setErrors((p) => (p[key] ? { ...p, [key]: undefined } : p));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    if (!name.trim()) next.name = "Enter your name.";
    if (!email.trim()) next.email = "Enter your email address.";
    else if (!EMAIL_RE.test(email.trim())) next.email = "That doesn't look like a valid email address.";
    if (password.length < 8) next.password = "Use at least 8 characters.";
    if (confirm !== password) next.confirm = "Passwords don't match.";
    if (!terms) next.terms = "Agree to the Terms and Privacy Policy to continue.";
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    setLoading(true);
    const fd = new FormData();
    fd.set("name", name.trim());
    fd.set("email", email.trim());
    fd.set("password", password);
    fd.set("turnstileToken", turnstileToken ?? "");
    const result = await signUpWithPassword({}, fd);
    setLoading(false);
    if (result?.requiresEmailConfirmation) {
      if (refParam) {
        try {
          localStorage.setItem(REFERRAL_CODE_KEY, refParam.toUpperCase());
        } catch {}
      }
      toast("Check your email to confirm your account, then sign in.");
      router.replace("/login");
      return;
    }
    if (result?.error) {
      setErrors({ form: result.error });
      return;
    }
    if (result?.success) {
      signIn(name.trim());
      void claimReferral(refParam);
      toast("Welcome to Getnayi");
      router.replace("/feed");
    }
  };

  const google = async () => {
    setGoogleLoading(true);
    if (refParam) {
      try {
        localStorage.setItem(REFERRAL_CODE_KEY, refParam.toUpperCase());
      } catch {}
    }
    await signInWithGoogle();
  };

  const back = () => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
    } else {
      router.push("/login");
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
            <h1 className="au-title">Create account</h1>
            <p className="au-sub">Join Getnayi to discover products worth your money.</p>
          </div>

          <form onSubmit={submit} noValidate className="au-form">
            <Field
              icon={<User size={20} strokeWidth={1.75} />}
              type="text"
              placeholder="Name"
              autoComplete="name"
              value={name}
              onChange={(v) => {
                setName(v);
                clearError("name");
              }}
              error={errors.name}
            />
            <Field
              icon={<Mail size={20} strokeWidth={1.75} />}
              type="email"
              placeholder="Email"
              autoComplete="email"
              value={email}
              onChange={(v) => {
                setEmail(v);
                clearError("email");
              }}
              error={errors.email}
            />
            <Field
              icon={<Lock size={20} strokeWidth={1.75} />}
              type={showPw ? "text" : "password"}
              placeholder="Password"
              autoComplete="new-password"
              value={password}
              onChange={(v) => {
                setPassword(v);
                clearError("password");
                if (errors.confirm && v === confirm) clearError("confirm");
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
            <Field
              icon={<Lock size={20} strokeWidth={1.75} />}
              type={showConfirm ? "text" : "password"}
              placeholder="Confirm password"
              autoComplete="new-password"
              value={confirm}
              onChange={(v) => {
                setConfirm(v);
                clearError("confirm");
              }}
              error={errors.confirm}
              trailing={
                <button
                  type="button"
                  onClick={() => setShowConfirm((v) => !v)}
                  aria-label={showConfirm ? "Hide password" : "Show password"}
                  className="au-iconBtn"
                >
                  {showConfirm ? <EyeOff size={20} strokeWidth={1.75} /> : <Eye size={20} strokeWidth={1.75} />}
                </button>
              }
            />

            <div style={{ marginTop: "4px" }}>
              <label className="au-checkboxRow">
                <input
                  type="checkbox"
                  checked={terms}
                  onChange={(e) => {
                    setTerms(e.target.checked);
                    if (e.target.checked) clearError("terms");
                  }}
                  style={{
                    position: "absolute",
                    width: "1px",
                    height: "1px",
                    margin: "-1px",
                    overflow: "hidden",
                    clip: "rect(0,0,0,0)",
                    border: 0,
                    padding: 0,
                  }}
                />
                <span
                  aria-hidden="true"
                  className={
                    terms
                      ? "au-checkboxBox au-checkboxBox--checked"
                      : errors.terms
                        ? "au-checkboxBox au-checkboxBox--error"
                        : "au-checkboxBox"
                  }
                >
                  {terms && <Check size={16} strokeWidth={2} />}
                </span>
                <span className="au-checkboxText">
                  I agree to the{" "}
                  <Link href="/legal/terms-of-service" onClick={(e) => e.stopPropagation()}>
                    Terms of Service
                  </Link>{" "}
                  and{" "}
                  <Link href="/legal/privacy-policy" onClick={(e) => e.stopPropagation()}>
                    Privacy Policy
                  </Link>
                </span>
              </label>
              {errors.terms && <p className="au-fieldError">{errors.terms}</p>}
            </div>

            {errors.form && <p className="au-error">{errors.form}</p>}

            <Turnstile onToken={setTurnstileToken} />

            <button
              type="submit"
              disabled={loading || googleLoading}
              className="au-btn au-btn--primary au-btnCenter"
              style={{ marginTop: "8px" }}
            >
              {loading ? "Creating account..." : "Create account"}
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

          <button type="button" onClick={onForgot} className="au-link" style={{ marginTop: "16px" }}>
            Forgot password?
          </button>

          <div className="au-footer">
            <p className="au-footerText">
              Already have an account?{" "}
              <Link href="/login" className="au-link">
                Sign in
              </Link>
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}

function ForgotPassword({ onBack }: { onBack: () => void }) {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) {
      setError("Enter your email address.");
      return;
    }
    if (!EMAIL_RE.test(email.trim())) {
      setError("That doesn't look like a valid email address.");
      return;
    }
    setError(undefined);
    setLoading(true);
    const fd = new FormData();
    fd.set("email", email.trim());
    const result = await resetPassword({}, fd);
    setLoading(false);
    if (result?.error) {
      setError(result.error);
      return;
    }
    setSent(true);
  };

  return (
    <main className="au-root">
      <div className="au-backRow">
        <button type="button" onClick={onBack} aria-label="Back" className="au-backBtn">
          <ChevronLeft size={24} strokeWidth={2} />
        </button>
      </div>
      <div className="au-outer">
        <div className="au-shell">
          <div className="au-hero">
            <DiscoveryPath size={240} animate={false} />
          </div>
          <div className="au-header">
            <h1 className="au-title">{sent ? "Check your email" : "Forgot password"}</h1>
            {!sent && <p className="au-sub">Enter the email on your account and we&apos;ll send you a reset link.</p>}
          </div>
          {sent ? (
            <div style={{ width: "100%" }}>
              <div className="au-sentIcon">
                <Check size={24} strokeWidth={2} />
              </div>
              <p className="au-sentText">
                We sent a password reset link to <strong>{email.trim()}</strong>. Follow the link to set a new
                password.
              </p>
              <p className="au-caption">No email yet? Check your spam folder.</p>
              <button type="button" onClick={onBack} className="au-btn au-btn--primary" style={{ marginTop: "24px" }}>
                Back to create account
              </button>
            </div>
          ) : (
            <form onSubmit={submit} noValidate className="au-form">
              <Field
                icon={<Mail size={20} strokeWidth={1.75} />}
                type="email"
                placeholder="Email"
                autoComplete="email"
                value={email}
                onChange={(v) => {
                  setEmail(v);
                  if (error) setError(undefined);
                }}
                error={error}
              />
              <button type="submit" disabled={loading} className="au-btn au-btn--primary au-btnCenter" style={{ marginTop: "8px" }}>
                {loading ? "Sending link..." : "Send reset link"}
              </button>
            </form>
          )}
          <div className="au-footer">
            <p className="au-footerText">
              {sent ? "Remembered it? " : "Already have an account? "}
              <Link href="/login" className="au-link">
                Sign in
              </Link>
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
