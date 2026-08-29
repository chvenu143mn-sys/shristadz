"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { User, Mail, Lock, Eye, EyeOff, Check, ChevronLeft } from "lucide-react";
import { useApp } from "@/store";
import { useToast } from "@/components/ui/Toast";
import { DiscoveryPath } from "@/components/illustrations/DiscoveryPath";
import { Turnstile } from "@/components/ui/Turnstile";
import { signUpWithPassword, signInWithGoogle } from "@/lib/supabase/actions";
import { REFERRAL_CODE_KEY } from "@/components/landing/ReferralCapture";
import { AuthFooter } from "./AuthFooter";
import { claimReferral, EMAIL_RE, Field, GoogleIcon } from "@/features/auth/AuthShared";

export function CreateAccount({ onForgot }: { onForgot: () => void }) {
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

          <AuthFooter />
        </div>
      </div>
    </main>
  );
}
