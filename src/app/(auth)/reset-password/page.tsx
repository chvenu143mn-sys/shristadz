"use client";

import { useState, Suspense } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Lock, Eye, EyeOff, ChevronLeft } from "lucide-react";

import { updatePassword } from "@/lib/supabase/actions";
import { firstUnmetRule, isCommonPassword, COMMON_PASSWORD_ERROR } from "@/lib/password-policy";
import { PasswordChecklist } from "@/components/auth/PasswordChecklist";
import { MASK_SENSITIVE_FIELDS } from "@/lib/privacy-masking";
import { useBack } from "@/hooks/useBack";
import { AuthBrand } from "@/features/auth/AuthShared";
import { LoadingState } from "@/components/states/LoadingState";
import { useContent } from "@/lib/use-content";
import "@/features/auth/auth.css";

type Strength = { score: 0 | 1 | 2 | 3 | 4; key: string; color: string };

function assess(pw: string): Strength {
  if (!pw) return { score: 0, key: "", color: "var(--au-surface-3)" };
  if (isCommonPassword(pw)) return { score: 1, key: "auth.strength.too_common", color: "var(--au-danger)" };
  let pts = 0;
  if (pw.length >= 8) pts++;
  if (pw.length >= 16) pts++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) pts++;
  if (/\d/.test(pw)) pts++;
  if (/[^A-Za-z0-9]/.test(pw)) pts++;
  if (pts <= 1) return { score: 1, key: "auth.strength.weak", color: "var(--au-danger)" };
  if (pts === 2) return { score: 2, key: "auth.strength.fair", color: "var(--color-accent)" };
  if (pts === 3 || pts === 4) return { score: 3, key: "auth.strength.good", color: "var(--color-accent)" };
  return { score: 4, key: "auth.strength.strong", color: "var(--color-accent)" };
}

function ResetPasswordForm() {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [signedOut, setSignedOut] = useState(false);
  const router = useRouter();
  const goBack = useBack("/login");
  const { entries: t } = useContent({
    "auth.back_label": "Back",
    "auth.reset.title": "New password",
    "auth.reset.subtitle": "At least 8 characters, up to 128. Longer is stronger.",
    "auth.reset.new_password_placeholder": "New password",
    "auth.reset.confirm_placeholder": "Confirm password",
    "auth.show_password": "Show password",
    "auth.hide_password": "Hide password",
    "auth.reset.update_button": "Update password",
    "auth.reset.done_title": "Password updated",
    "auth.reset.done_signed_out": "Please sign in with your new password.",
    "auth.reset.done_taking_back": "Taking you back to the feed...",
    "auth.reset.done_continue_signin": "Continue to sign in",
    "auth.reset.done_continue_feed": "Continue to feed",
    "auth.error.passwords_mismatch": "Passwords don't match.",
    "auth.strength.too_common": "Too common",
    "auth.strength.weak": "Weak",
    "auth.strength.fair": "Fair",
    "auth.strength.good": "Good",
    "auth.strength.strong": "Strong",
    "auth.strength.add_chars": "Add letters, numbers, and symbols.",
  });

  const strength = assess(password);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const unmet = firstUnmetRule(password);
    if (unmet) {
      setError(unmet);
      return;
    }
    if (isCommonPassword(password)) {
      setError(COMMON_PASSWORD_ERROR);
      return;
    }
    if (password !== confirm) {
      setError(t["auth.error.passwords_mismatch"]);
      return;
    }
    setError(null);
    setLoading(true);
    const fd = new FormData();
    fd.set("password", password);
    let result: Awaited<ReturnType<typeof updatePassword>>;
    try {
      result = await updatePassword({}, fd);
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
    setDone(true);
    setSignedOut(!!result?.signedOut);
    if (result?.signedOut) {
      setTimeout(() => router.replace("/login?message=password-updated-sign-in"), 1500);
    } else {
      setTimeout(() => router.replace("/feed"), 1500);
    }
  };

  if (done) {
    return (
      <main className="au-root">
        <div className="au-centerStack">
          <h1 className="au-centerTitle">{t["auth.reset.done_title"]}</h1>
          <p className="au-centerSub">{signedOut ? t["auth.reset.done_signed_out"] : t["auth.reset.done_taking_back"]}</p>
          <Link href={signedOut ? "/login" : "/feed"} className="au-link" style={{ marginTop: "16px" }}>
            {signedOut ? t["auth.reset.done_continue_signin"] : t["auth.reset.done_continue_feed"]}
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
            <h1 className="au-title">{t["auth.reset.title"]}</h1>
            <p className="au-sub">{t["auth.reset.subtitle"]}</p>
          </div>
          <form onSubmit={submit} noValidate className="au-form">
            <div className="au-field">
              <div className="au-fieldBox">
                <span className="au-fieldIcon">
                  <Lock size={20} strokeWidth={1.75} />
                </span>
                <input
                  type={showPw ? "text" : "password"}
                  placeholder={t["auth.reset.new_password_placeholder"]}
                  autoComplete="new-password"
                  name="new-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError(null);
                  }}
                  {...MASK_SENSITIVE_FIELDS}
                  className="au-input"
                />
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  aria-label={showPw ? t["auth.hide_password"] : t["auth.show_password"]}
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
                  {strength.key && (
                    <>
                      <strong>{t[strength.key]}</strong>
                        {strength.score < 4 && t["auth.strength.add_chars"]}
                    </>
                  )}
                </p>
                <PasswordChecklist password={password} />
              </div>
            )}
            <div className="au-field">
              <div className="au-fieldBox">
                <span className="au-fieldIcon">
                  <Lock size={20} strokeWidth={1.75} />
                </span>
                <input
                  type={showPw ? "text" : "password"}
                  placeholder={t["auth.reset.confirm_placeholder"]}
                  autoComplete="new-password"
                  name="confirm-password"
                  value={confirm}
                  onChange={(e) => {
                    setConfirm(e.target.value);
                    if (error) setError(null);
                  }}
                  {...MASK_SENSITIVE_FIELDS}
                  className="au-input"
                />
              </div>
            </div>
            {error && <p className="au-error" role="alert">{error}</p>}
            <button type="submit" disabled={loading} className="au-btn au-btn--primary">
              {loading ? "Updating..." : t["auth.reset.update_button"]}
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<LoadingState compact />}>
      <ResetPasswordForm />
    </Suspense>
  );
}
