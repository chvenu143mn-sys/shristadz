"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Mail, Lock, Eye, EyeOff, ChevronLeft } from "lucide-react";
import { useApp } from "@/store";
import { useToast } from "@/components/ui/Toast";
import { Turnstile } from "@/components/ui/Turnstile";
import { signInWithPassword, signInWithGoogle } from "@/lib/supabase/actions";
import { resolvePostAuthDestination } from "@/lib/supabase/flow-actions";
import { isSafeRedirectPath } from "@/lib/redirect";
import { claimReferral, EMAIL_RE, Field, GoogleIcon } from "@/features/auth/AuthShared";

import { AuthFooter } from "./AuthFooter";

export function LoginForm() {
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

  const rawRedirect = searchParams.get("redirect") ?? searchParams.get("next") ?? "/feed";
  const redirect = isSafeRedirectPath(rawRedirect) ? rawRedirect : "/feed";
  const deleteIntent = searchParams.get("intent") === "delete";

  useEffect(() => {
    if (searchParams.get("error") === "mfa_expired") {
      setErrors({ form: "That verification timed out. Sign in again to continue." });
    }
    if (searchParams.get("verified") === "1") {
      toast("Email verified — sign in to continue.");
    }
  }, [searchParams, toast]);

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
      if (result.mfaRequired) {
        // Never sign the client store in before the second factor clears; the
        // challenge page owns the hand-off. Carry the original destination so
        // the user still lands where they were headed after verifying.
        toast("Verify it's you to continue");
        router.replace(`/login/mfa?redirect=${encodeURIComponent(redirect)}`);
        return;
      }
      signIn(email.split("@")[0]);
      void claimReferral(null);
      toast("Welcome back");
      // The destination is decided by authoritative server state, never by the
      // local `onboarded` flag (which is what forced re-onboarding on a fresh
      // browser and caused the duplicate login screens).
      const destination = await resolvePostAuthDestination(redirect);
      router.replace(destination);
      router.refresh();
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
          <ChevronLeft size={22} strokeWidth={2} />
        </button>
      </div>
      <div className="au-outer">
        <div className="au-shell">
          <div className="au-header">
            <h1 className="au-title">Welcome back</h1>
            <p className="au-sub">
              {deleteIntent ? "Sign in to verify your identity and manage account deletion." : "Sign in to save videos, follow creators, and shop."}
            </p>
          </div>

          <form onSubmit={submit} noValidate className="au-form">
            <Field
              icon={<Mail size={20} strokeWidth={1.75} />}
              type="email"
              placeholder="Email"
              autoComplete="email"
              name="email"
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
              name="password"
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

            {errors.form && <p className="au-error" role="alert">{errors.form}</p>}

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
            style={{ gap: "10px" }}
          >
            <GoogleIcon />
            {googleLoading ? "Connecting..." : "Continue with Google"}
          </button>

          <div style={{ display: "flex", justifyContent: "center", marginTop: 16 }}>
            <button type="button" onClick={guest} className="au-link au-linkMuted">
              Continue as guest
            </button>
          </div>

          <AuthFooter />
        </div>
      </div>
    </main>
  );
}
