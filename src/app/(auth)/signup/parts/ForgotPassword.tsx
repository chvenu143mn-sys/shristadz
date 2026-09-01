"use client";

import { useState } from "react";
import { Check, ChevronLeft, Mail, Compass, Upload, Search, Bell, User, Bookmark, GitCompare, Video } from "lucide-react";
import { resetPassword } from "@/lib/supabase/actions";
import Link from "next/link";
import { EMAIL_RE, Field } from "@/features/auth/AuthShared";

export function ForgotPassword({ onBack }: { onBack: () => void }) {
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
            <div style={{width:64,height:64,borderRadius:12,display:'grid',placeItems:'center',background:'#111318',border:'1px solid rgba(255,255,255,.08)'}} aria-hidden><Video size={29} strokeWidth={1.75} style={{color:'rgba(255,255,255,0.56)'}} /></div>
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
