"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Mail, ChevronLeft, Compass, Upload, Search, Bell, User, Bookmark, GitCompare, Video } from "lucide-react";

import { resetPassword } from "@/lib/supabase/actions";
import "@/features/auth/auth.css";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const router = useRouter();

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
        <button type="button" onClick={() => router.back()} aria-label="Back" className="au-backBtn">
          <ChevronLeft size={24} strokeWidth={2} />
        </button>
      </div>
      <div className="au-outer">
        <div className="au-shell">
          <div className="au-hero">
            <div style={{width:64,height:64,borderRadius:12,display:'grid',placeItems:'center',background:'#111318',border:'1px solid rgba(255,255,255,.08)'}} aria-hidden><Video size={29} strokeWidth={1.75} style={{color:'rgba(255,255,255,0.56)'}} /></div>
          </div>
          <div className="au-header">
            <h1 className="au-title">Reset password</h1>
            <p className="au-sub">Enter the email tied to your account.</p>
          </div>
          <form onSubmit={submit} noValidate className="au-form">
            <div className="au-field">
              <div className={error ? "au-fieldBox au-fieldBox--error" : "au-fieldBox"}>
                <span className="au-fieldIcon">
                  <Mail size={20} strokeWidth={1.75} />
                </span>
                <input
                  type="email"
                  placeholder="Email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (error) setError(null);
                  }}
                  aria-invalid={!!error}
                  spellCheck={false}
                  className="au-input"
                />
              </div>
              {error && <p className="au-fieldError">{error}</p>}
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
