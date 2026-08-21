"use client";

import { Eye, EyeOff } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { TopBar } from "@/components/ui/TopBar";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/utils/cn";

const COMMON = new Set([
  "password", "password123", "12345678", "123456789", "12345678910", "qwerty123",
  "letmein2024", "iloveyou1", "admin12345", "welcome123",
]);

type Strength = { score: 0 | 1 | 2 | 3 | 4; label: string; color: string };

function assess(pw: string): Strength {
  if (!pw) return { score: 0, label: "", color: "bg-surface-3" };
  if (COMMON.has(pw.toLowerCase())) return { score: 1, label: "Too common", color: "bg-like" };
  let pts = 0;
  if (pw.length >= 12) pts++;
  if (pw.length >= 16) pts++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) pts++;
  if (/\d/.test(pw)) pts++;
  if (/[^A-Za-z0-9]/.test(pw)) pts++;
  if (pts <= 1) return { score: 1, label: "Weak", color: "bg-like" };
  if (pts === 2) return { score: 2, label: "Fair", color: "bg-ink-3" };
  if (pts === 3 || pts === 4) return { score: 3, label: "Good", color: "bg-ink-2" };
  return { score: 4, label: "Strong", color: "bg-ink" };
}

function PasswordField({
  label,
  value,
  onChange,
  autoComplete,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete: string;
}) {
  const [show, setShow] = useState(false);
  return (
    <label className="block">
      <span className="mb-1.5 block text-caption font-medium text-ink-2">{label}</span>
      <div className="relative">
        <input
          type={show ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          className="h-12 w-full rounded-rmd border border-line bg-surface px-3.5 pr-11 text-body text-ink placeholder:text-ink-3 focus:border-line-strong focus:outline-none"
        />
        <button
          type="button"
          aria-label={show ? "Hide password" : "Show password"}
          onClick={() => setShow(!show)}
          className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1.5 text-ink-3 transition-colors duration-state ease-calm hover:text-ink"
        >
          {show ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
    </label>
  );
}

export function SecurityClient({ isGoogleOnly }: { isGoogleOnly: boolean }) {
  const router = useRouter();
  const { toast } = useToast();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const strength = assess(next);
  const bars = strength.score;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (next.length < 12) {
      setError("New password must be at least 12 characters.");
      return;
    }
    if (strength.score < 2) {
      setError("Choose a stronger password.");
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
        setError(
          typeof json?.error === "string" ? json.error : "Couldn't update your password. Try again."
        );
        return;
      }
      toast("Password updated — please sign in again");
      setTimeout(() => router.replace("/login"), 1200);
    } catch {
      setError("Couldn't update your password. Try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-[100dvh] pb-[calc(76px+env(safe-area-inset-bottom))]">
      <TopBar title="Security" showBack onBack={() => router.back()} />

      <div className="mx-auto w-full max-w-md px-4 pb-8">
        <section className="pt-6">
          <h2 className="pb-2 text-caption font-medium text-ink-3">Password</h2>

          {isGoogleOnly ? (
            <div className="rounded-rmd border border-line bg-surface p-4">
              <p className="text-body text-ink">You sign in with Google</p>
              <p className="mt-1 text-caption text-ink-3">
                Your password is managed by Google. If you want a separate Getnayi password,
                reset the password for this email and sign in with it.
              </p>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-4">
              <PasswordField
                label="Current password"
                value={current}
                onChange={setCurrent}
                autoComplete="current-password"
              />
              <div>
                <PasswordField
                  label="New password"
                  value={next}
                  onChange={setNext}
                  autoComplete="new-password"
                />
                {next && (
                  <div className="mt-2">
                    <div className="flex gap-1">
                      {[1, 2, 3, 4].map((i) => (
                        <span
                          key={i}
                          className={cn(
                            "h-1 flex-1 rounded-full transition-colors duration-state ease-calm",
                            i <= bars ? strength.color : "bg-surface-3"
                          )}
                        />
                      ))}
                    </div>
                    <p className="mt-1 text-caption text-ink-3">{strength.label}</p>
                  </div>
                )}
              </div>
              <PasswordField
                label="Confirm new password"
                value={confirm}
                onChange={setConfirm}
                autoComplete="new-password"
              />

              <p className="text-caption text-ink-3">
                After changing your password, you&rsquo;ll be signed out on all devices.
              </p>

              {error && (
                <p className="text-body text-like" role="alert">
                  {error}
                </p>
              )}

              <Button type="submit" variant="primary" fullWidth loading={loading}>
                Update password
              </Button>
            </form>
          )}
        </section>
      </div>
    </main>
  );
}
