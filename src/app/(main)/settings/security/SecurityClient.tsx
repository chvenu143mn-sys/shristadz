"use client";

import { Eye, EyeOff, ChevronLeft, Check } from "lucide-react";
import { useRouter } from "next/navigation";
import { useBack } from "@/hooks/useBack";
import { useState } from "react";
import { useToast } from "@/lib/ui/Toast";
import { MfaClient } from "@/features/settings/MfaClient";
import { PasswordChecklist } from "@/components/auth/PasswordChecklist";
import { firstUnmetRule } from "@/lib/password-policy";
import "@/features/settings/settings.css";
import { useContent } from "@/lib/use-content";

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

type Strength = { score: 0 | 1 | 2 | 3 | 4; label: string };

function assess(pw: string): Strength {
  if (!pw) return { score: 0, label: "" };
  if (COMMON.has(pw.toLowerCase())) return { score: 1, label: "Too common" };
  let pts = 0;
  if (pw.length >= 8) pts++;
  if (pw.length >= 16) pts++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) pts++;
  if (/\d/.test(pw)) pts++;
  if (/[^A-Za-z0-9]/.test(pw)) pts++;
  if (pts <= 1) return { score: 1, label: "Weak" };
  if (pts === 2) return { score: 2, label: "Fair" };
  if (pts === 3 || pts === 4) return { score: 3, label: "Good" };
  return { score: 4, label: "Strong" };
}

function PasswordField({
  label,
  value,
  onChange,
  autoComplete,
  name,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete: string;
  name: string;
}) {
  const [show, setShow] = useState(false);
  const { entries: t } = useContent({
    "auth.show_password": "Show password",
    "auth.hide_password": "Hide password",
  });
  return (
    <label className="st-field">
      <span className="st-label">{label}</span>
      <span className="st-inputWrap">
        <input
          type={show ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          name={name}
          className="st-input st-input--withAction"
        />
        <button
          type="button"
          aria-label={show ? t["auth.hide_password"] : t["auth.show_password"]}
          onClick={() => setShow(!show)}
          className="st-inputAction"
        >
          {show ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </span>
    </label>
  );
}

export function SecurityClient({ isGoogleOnly }: { isGoogleOnly: boolean }) {
  const router = useRouter();
  const goBack = useBack("/settings");
  const { toast } = useToast();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const { entries: t } = useContent({
    "ui.back_label": "Back",
    "settings.security_topbar": "Security",
    "settings.security_password_head": "Password",
    "settings.security_google_only": "You sign in with Google",
    "settings.security_google_help": "Your password is managed by Google. If you want a separate Getnayi password, reset the password for this email and sign in with it.",
    "settings.security_current_password": "Current password",
    "settings.security_new_password": "New password",
    "settings.security_confirm_password": "Confirm new password",
    "settings.security_change_help": "After changing your password, you'll be signed out on all devices.",
    "settings.security_update_password": "Update password",
    "settings.security_updating": "Updating…",
  });

  const strength = assess(next);
  const bars = strength.score;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const unmet = firstUnmetRule(next);
    if (unmet) {
      setError(unmet);
      return;
    }
    if (COMMON.has(next.toLowerCase())) {
      setError("That password is too common. Try something less guessable.");
      return;
    }
    if (next !== confirm) {
      setError("New passwords don't match.");
      return;
    }
    if (next === current) {
      setError("New password must be different from your current one.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword: current, newPassword: next }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(typeof json?.error === "string" ? json.error : "Couldn't update your password. Try again.");
        return;
      }
      toast("Password updated  -  please sign in again");
      setSuccess("Password updated. Signing you out…");
      setCurrent("");
      setNext("");
      setConfirm("");
      setTimeout(() => router.replace("/login"), 1200);
    } catch {
      setError("Couldn't update your password. Try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="st-root">
      <header className="st-topbar">
        <div className="st-topbar-left">
          <button type="button" aria-label={t["ui.back_label"]} onClick={() => goBack()} className="st-backbtn">
            <ChevronLeft size={22} strokeWidth={2} />
          </button>
          <h1 className="st-topbar-title">{t["settings.security_topbar"]}</h1>
        </div>
      </header>

      <div className="st-shell" style={{ maxWidth: 480 }}>
        <section className="st-section" style={{ marginTop: 24 }}>
          <h2 className="st-section-head">{t["settings.security_password_head"]}</h2>

          {isGoogleOnly ? (
            <div className="st-card" style={{ padding: 16 }}>
              <p className="st-row-title">{t["settings.security_google_only"]}</p>
              <p className="st-help" style={{ marginTop: 6 }}>
                {t["settings.security_google_help"]}
              </p>
            </div>
          ) : (
            <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: 16, marginTop: 8 }}>
              <PasswordField label={t["settings.security_current_password"]} value={current} onChange={setCurrent} autoComplete="current-password" name="current-password" />
              <div>
                <PasswordField label={t["settings.security_new_password"]} value={next} onChange={setNext} autoComplete="new-password" name="new-password" />
                {next && (
                  <div className="st-strength">
                    <div className="st-strengthBars">
                      {[1, 2, 3, 4].map((i) => (
                        <span
                          key={i}
                          className={`st-strengthBar ${i <= bars ? `st-strengthBar--on${bars}` : ""}`}
                        />
                      ))}
                    </div>
                    <p className="st-strengthLabel">{strength.label}</p>
                    <PasswordChecklist password={next} />
                  </div>
                )}
              </div>
              <PasswordField label={t["settings.security_confirm_password"]} value={confirm} onChange={setConfirm} autoComplete="new-password" name="confirm-password" />

              <p className="st-help">{t["settings.security_change_help"]}</p>

              {error && (
                <p className="st-error" role="alert">
                  {error}
                </p>
              )}

              {success && (
                <p className="flex items-center gap-1.5 text-micro font-medium text-success" role="status">
                  <Check size={14} />
                  {success}
                </p>
              )}

              <button type="submit" className="st-btn st-btn--primary st-btn--full" disabled={loading || !!success}>
                {loading ? t["settings.security_updating"] : t["settings.security_update_password"]}
              </button>
            </form>
          )}
        </section>

        <MfaClient />
      </div>
    </div>
  );
}
