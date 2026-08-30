"use client";

import { useEffect, useState, Suspense } from "react";
import { useRouter } from "next/navigation";
import { Lock, Eye, EyeOff } from "lucide-react";
import { DiscoveryPath } from "@/components/illustrations/DiscoveryPath";
import { updatePassword } from "@/lib/supabase/actions";
import { createClient as createBrowserClient } from "@/lib/supabase/client";
import "@/features/auth/auth.css";

const COMMON = new Set([
  "password",
  "password123",
  "12345678",
  "123456789",
  "12345678910",
  "qwerty123",
  "letmein2024",
  "iloveyou1",
  "admin12345",
  "welcome123",
]);

type Strength = { score: 0 | 1 | 2 | 3 | 4; label: string; color: string };

function assess(pw: string): Strength {
  if (!pw) return { score: 0, label: "", color: "var(--au-surface-3)" };
  if (COMMON.has(pw.toLowerCase())) return { score: 1, label: "Too common", color: "var(--au-danger)" };
  let pts = 0;
  if (pw.length >= 12) pts++;
  if (pw.length >= 16) pts++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) pts++;
  if (/\d/.test(pw)) pts++;
  if (/[^A-Za-z0-9]/.test(pw)) pts++;
  if (pts <= 1) return { score: 1, label: "Weak", color: "var(--au-danger)" };
  if (pts === 2) return { score: 2, label: "Fair", color: "var(--au-ink-3)" };
  if (pts === 3 || pts === 4) return { score: 3, label: "Good", color: "var(--au-ink-2)" };
  return { score: 4, label: "Strong", color: "var(--au-ink)" };
}

function ResetPasswordForm() {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [linkState, setLinkState] = useState<"checking" | "valid" | "invalid">("checking");
  const router = useRouter();

  // A recovery link grants a session. No session (expired/already-used link)
  // means the form would silently fail on submit — check up front instead.
  useEffect(() => {
    let cancelled = false;
    const supabase = createBrowserClient();
    const timer = setTimeout(async () => {
      const { data } = await supabase.auth.getSession().catch(() => ({ data: { session: null } }));
      if (!cancelled) setLinkState(data.session ? "valid" : "invalid");
    }, 800);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, []);

  const strength = assess(password);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 12) {
      setError("Password must be at least 12 characters.");
      return;
    }
    if (strength.score < 2) {
      setError("Choose a stronger password.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords don't match.");
      return;
    }
    setError(null);
    setLoading(true);
    const fd = new FormData();
    fd.set("password", password);
    const result = await updatePassword({}, fd);
    setLoading(false);
    if (result?.error) {
      setError(result.error);
      return;
    }
    setDone(true);
    if (result?.signedOut) {
      setTimeout(() => router.replace("/login"), 1500);
    } else {
      setTimeout(() => router.replace("/feed"), 1500);
    }
  };

  if (done) {
    return (
      <main className="au-root">
        <div className="au-centerStack">
          <h1 className="au-centerTitle">Password updated</h1>
          <p className="au-centerSub">Taking you back to the feed...</p>
        </div>
      </main>
    );
  }

  if (linkState === "checking") {
    return (
      <main className="au-root">
        <div className="au-centerStack">
          <p className="au-centerSub">Checking your reset link…</p>
        </div>
      </main>
    );
  }

  if (linkState === "invalid") {
    return (
      <main className="au-root">
        <div className="au-centerStack">
          <h1 className="au-centerTitle">Link expired</h1>
          <p className="au-centerSub">
            This password reset link is invalid or has expired. Request a new one.
          </p>
          <a href="/forgot-password" className="au-btn au-btn--primary" style={{ marginTop: 16 }}>
            Request new link
          </a>
        </div>
      </main>
    );
  }

  return (
    <main className="au-root">
      <div className="au-outer">
        <div className="au-shell">
          <div className="au-hero">
            <DiscoveryPath size={240} animate={false} />
          </div>
          <div className="au-header">
            <h1 className="au-title">New password</h1>
            <p className="au-sub">At least 12 characters. Longer is stronger.</p>
          </div>
          <form onSubmit={submit} noValidate className="au-form">
            <div className="au-field">
              <div className="au-fieldBox">
                <span className="au-fieldIcon">
                  <Lock size={20} strokeWidth={1.75} />
                </span>
                <input
                  type={showPw ? "text" : "password"}
                  placeholder="New password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError(null);
                  }}
                  className="au-input"
                />
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  aria-label={showPw ? "Hide password" : "Show password"}
                  className="au-iconBtn"
                >
                  {showPw ? <EyeOff size={20} strokeWidth={1.75} /> : <Eye size={20} strokeWidth={1.75} />}
                </button>
              </div>
            </div>
            {password && (
              <div className="au-strength">
                <div className="au-strengthBar">
                  {[0, 1, 2, 3].map((i) => (
                    <span
                      key={i}
                      className="au-strengthSeg"
                      style={{ background: strength.score > i ? strength.color : "var(--au-surface-3)" }}
                    />
                  ))}
                </div>
                <p className="au-strengthLabel">
                  {strength.label && (
                    <>
                      <strong>{strength.label}</strong>
                      {strength.score < 4 && " — use upper, lower, numbers and symbols."}
                    </>
                  )}
                </p>
              </div>
            )}
            <div className="au-field">
              <div className="au-fieldBox">
                <span className="au-fieldIcon">
                  <Lock size={20} strokeWidth={1.75} />
                </span>
                <input
                  type={showPw ? "text" : "password"}
                  placeholder="Confirm password"
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(e) => {
                    setConfirm(e.target.value);
                    if (error) setError(null);
                  }}
                  className="au-input"
                />
              </div>
            </div>
            {error && <p className="au-error">{error}</p>}
            <button type="submit" disabled={loading} className="au-btn au-btn--primary">
              {loading ? "Updating..." : "Update password"}
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ResetPasswordForm />
    </Suspense>
  );
}
