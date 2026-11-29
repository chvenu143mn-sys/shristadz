"use client";

import { useState } from "react";
import { Check, ChevronLeft, Mail } from "lucide-react";
import { resetPassword } from "@/lib/supabase/actions";
import Link from "next/link";
import { EMAIL_RE, Field, AuthBrand } from "@/features/auth/AuthShared";
import { useContent } from "@/lib/use-content";

export function ForgotPassword({ onBack }: { onBack: () => void }) {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const { entries: t } = useContent({
    "auth.back_label": "Back",
    "auth.forgot.title": "Forgot password",
    "auth.forgot.sent_title": "Check your email",
    "auth.forgot.subtitle_signup": "Enter the email on your account and we'll send you a reset link.",
    "auth.email_placeholder": "Email",
    "auth.forgot.send_button": "Send reset link",
    "auth.forgot.spam_caption": "No email yet? Check your spam folder.",
    "auth.forgot.back_create": "Back to create account",
    "auth.already_have": "Already have an account?",
    "auth.remembered": "Remembered it?",
    "auth.sign_in": "Sign in",
    "auth.error.email_required": "Enter your email address.",
    "auth.error.email_invalid": "That doesn't look like a valid email address.",
  });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) {
      setError(t["auth.error.email_required"]);
      return;
    }
    if (!EMAIL_RE.test(email.trim())) {
      setError(t["auth.error.email_invalid"]);
      return;
    }
    setError(undefined);
    setLoading(true);
    const fd = new FormData();
    fd.set("email", email.trim());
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

  return (
    <main className="au-root">
      <div className="au-backRow">
        <button type="button" onClick={onBack} aria-label={t["auth.back_label"]} className="au-backBtn">
          <ChevronLeft size={22} strokeWidth={2} />
        </button>
      </div>
      <div className="au-outer">
        <div className="au-shell">
          <div className="au-header">
            <AuthBrand />
            <h1 className="au-title">{sent ? t["auth.forgot.sent_title"] : t["auth.forgot.title"]}</h1>
            {!sent && <p className="au-sub">{t["auth.forgot.subtitle_signup"]}</p>}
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
              <p className="au-caption">{t["auth.forgot.spam_caption"]}</p>
              <button type="button" onClick={onBack} className="au-btn au-btn--primary" style={{ marginTop: "24px" }}>
                {t["auth.forgot.back_create"]}
              </button>
            </div>
          ) : (
            <form onSubmit={submit} noValidate className="au-form">
              <Field
                icon={<Mail size={20} strokeWidth={1.75} />}
                type="email"
                placeholder={t["auth.email_placeholder"]}
                autoComplete="email"
                inputMode="email"
                enterKeyHint="send"
                value={email}
                onChange={(v) => {
                  setEmail(v);
                  if (error) setError(undefined);
                }}
                error={error}
                maskSensitive
              />
              <button type="submit" disabled={loading} className="au-btn au-btn--primary au-btnCenter" style={{ marginTop: "8px" }}>
                {loading ? "Sending link..." : t["auth.forgot.send_button"]}
              </button>
            </form>
          )}
          <div className="au-footer">
            <p className="au-footerText">
              {sent ? t["auth.remembered"] + " " : t["auth.already_have"] + " "}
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
