"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Mail, ChevronLeft } from "lucide-react";

import { resetPassword } from "@/lib/supabase/actions";
import { MASK_SENSITIVE_FIELDS } from "@/lib/privacy-masking";
import { useBack } from "@/hooks/useBack";
import { AuthBrand } from "@/features/auth/AuthShared";
import { useContent } from "@/lib/use-content";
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
  const { entries: t } = useContent({
    "auth.back_label": "Back",
    "auth.forgot.title": "Forgot password",
    "auth.forgot.subtitle": "Enter the email on your account and we'll send a reset link.",
    "auth.email_placeholder": "Email",
    "auth.forgot.send_button": "Send reset link",
    "auth.forgot.sent_title": "Check your email",
    "auth.forgot.expires_caption": "The link expires in 1 hour.",
    "auth.forgot.back_to_signin": "Back to sign in",
    "auth.remembered": "Remembered it?",
    "auth.sign_in": "Sign in",
    "auth.error.email_invalid": "That doesn't look like a valid email address.",
    "auth.error.link_expired": "That reset link has expired. Request a new one below.",
    "auth.error.link_incomplete": "That reset link is incomplete. Request a new one below.",
    "auth.error.link_failed": "That reset link did not work. Request a new one below.",
  });
  const linkError = searchParams.get("error");
  const linkErrorCopy =
    linkError === "expired"
      ? t["auth.error.link_expired"]
      : linkError === "missing_code"
        ? t["auth.error.link_incomplete"]
        : linkError
          ? t["auth.error.link_failed"]
          : null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = email.trim();
    if (!EMAIL_RE.test(trimmed)) {
      setError(t["auth.error.email_invalid"]);
      return;
    }
    setError(null);
    setLoading(true);
    const fd = new FormData();
    fd.set("email", trimmed);
    let result: Awaited<ReturnType<typeof resetPassword>>;
    try {
      result = await resetPassword({}, fd);
    } catch {
      setError("Network error - check your connection and try again.");
      return;
    } finally {
      setLoading(false);
    }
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
          <h1 className="au-centerTitle">{t["auth.forgot.sent_title"]}</h1>
          <p className="au-centerSub">
            If an account exists for <span style={{ color: "var(--au-ink)", fontWeight: 600 }}>{email}</span>,
            we&apos;ve sent password reset instructions. Please check your inbox.
          </p>
          <p className="au-caption">{t["auth.forgot.expires_caption"]}</p>
          <Link href="/login" className="au-link" style={{ marginTop: "16px" }}>
            {t["auth.forgot.back_to_signin"]}
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="au-root">
      <div className="au-backRow">
        <button type="button" onClick={goBack} aria-label={t["auth.back_label"]} className="au-backBtn">
          <ChevronLeft size={22} strokeWidth={2} />
        </button>
      </div>
      <div className="au-outer">
        <div className="au-shell">
          <div className="au-header">
            <AuthBrand />
            <h1 className="au-title">{t["auth.forgot.title"]}</h1>
            <p className="au-sub">{t["auth.forgot.subtitle"]}</p>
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
                  placeholder={t["auth.email_placeholder"]}
                  aria-label={t["auth.email_placeholder"]}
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
              {loading ? "Sending..." : t["auth.forgot.send_button"]}
            </button>
          </form>
          <div className="au-footer">
            <p className="au-footerText">
              {t["auth.remembered"]}{" "}
              <Link href="/login" className="au-link">
                {t["auth.sign_in"]}
              </Link>
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}
