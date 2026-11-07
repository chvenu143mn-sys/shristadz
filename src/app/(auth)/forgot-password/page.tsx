"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Mail, ChevronLeft } from "lucide-react";

import { resetPassword } from "@/lib/supabase/actions";
import { MASK_SENSITIVE_FIELDS } from "@/lib/privacy-masking";
import { useBack } from "@/hooks/useBack";
import { AuthBrand } from "@/features/auth/AuthShared";
import "@/features/auth/auth.css";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function ForgotPasswordPage() {
  return (
    <Suspense>
      <ForgotPasswordForm />
    </Suspense>
  );
}

function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const searchParams = useSearchParams();
  const goBack = useBack("/login");
  const linkError = searchParams.get("error");
  const linkErrorCopy =
    linkError === "expired"
      ? "That reset link has expired. Request a new one below."
      : linkError === "missing_code"
        ? "That reset link is incomplete. Request a new one below."
        : linkError
          ? "That reset link did not work. Request a new one below."
          : null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = email.trim();
    if (!EMAIL_RE.test(trimmed)) {
      setError("That doesn't look like a valid email address.");
      return;
    }
    setError(null);
    setLoading(true);
    const fd = new FormData();
    fd.set("email", trimmed);
    const result = await resetPassword({}, fd);
    setLoading(false);
    if (result?.error) {
      setError(result.error);
      return;
    }
    setSent(true);
  };

  if (sent) {
    return (
      <main className="au-root">
        <div className="au-centerStack">
          <AuthBrand />
          <h1 className="au-centerTitle">Check your email</h1>
          <p className="au-centerSub">
            If an account exists for <span style={{ color: "var(--au-ink)", fontWeight: 600 }}>{email}</span>,
            we&apos;ve sent password reset instructions. Please check your inbox.
          </p>
          <p className="au-caption">The link expires in 1 hour.</p>
          <Link href="/login" className="au-link" style={{ marginTop: "16px" }}>
            Back to sign in
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="au-root">
      <div className="au-backRow">
        <button type="button" onClick={goBack} aria-label="Back" className="au-backBtn">
          <ChevronLeft size={22} strokeWidth={2} />
        </button>
      </div>
      <div className="au-outer">
        <div className="au-shell">
          <div className="au-header">
            <AuthBrand />
            <h1 className="au-title">Forgot password</h1>
            <p className="au-sub">Enter the email on your account and we&apos;ll send a reset link.</p>
          </div>
          {linkErrorCopy && (
            <p className="au-fieldError" role="alert" style={{ marginBottom: 12 }}>
              {linkErrorCopy}
            </p>
          )}
          <form onSubmit={submit} noValidate className="au-form">
            <div className="au-field">
              <div className={error ? "au-fieldBox au-fieldBox--error" : "au-fieldBox"}>
                <span className="au-fieldIcon">
                  <Mail size={20} strokeWidth={1.75} />
                </span>
                <input
                  type="email"
                  placeholder="Email"
                  aria-label="Email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (error) setError(null);
                  }}
                  aria-invalid={!!error}
                  spellCheck={false}
                  {...MASK_SENSITIVE_FIELDS}
                  className="au-input"
                />
              </div>
              {error && <p className="au-fieldError" role="alert">{error}</p>}
            </div>
            <button type="submit" disabled={loading} className="au-btn au-btn--primary">
              {loading ? "Sending..." : "Send reset link"}
            </button>
          </form>
          <div className="au-footer">
            <p className="au-footerText">
              Remembered it?{" "}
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
