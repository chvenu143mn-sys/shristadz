"use client";

import { useState, Suspense } from "react";
import { useRouter } from "next/navigation";
import { Lock, Eye, EyeOff, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { updatePassword } from "@/lib/supabase/actions";

function ResetPasswordForm() {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const router = useRouter();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 12) {
      setError("Password must be at least 12 characters.");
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
    setTimeout(() => router.replace("/feed"), 1500);
  };

  if (done) {
    return (
      <main className="flex min-h-[100dvh] items-center justify-center bg-bg px-6 text-center">
        <div>
          <h1 className="text-display text-ink">Password updated</h1>
          <p className="mt-2 text-body text-ink-2">Taking you back to the feed...</p>
        </div>
      </main>
    );
  }

  return (
    <main className="flex min-h-[100dvh] flex-col bg-bg">
      <header
        className="flex items-center px-2 py-2.5"
        style={{ paddingTop: "calc(10px + env(safe-area-inset-top))" }}
      >
        <button
          type="button"
          onClick={() => router.push("/login")}
          aria-label="Back to sign in"
          className="flex h-9 w-9 items-center justify-center rounded-full text-ink-2 hover:bg-white/8 hover:text-ink"
        >
          <ArrowLeft size={22} strokeWidth={1.75} />
        </button>
      </header>

      <div className="flex flex-1 flex-col px-6 pt-4">
        <div className="mb-6">
          <h1 className="text-display tracking-tight text-ink">New password</h1>
          <p className="mt-2 text-body text-ink-2">
            At least 12 characters. Longer is stronger.
          </p>
        </div>

        <form onSubmit={submit} noValidate className="flex flex-col gap-3">
          <div className="flex items-center gap-2.5 rounded-rmd border border-line bg-surface px-3.5 focus-within:border-line-strong">
            <Lock size={18} strokeWidth={1.75} className="text-ink-3" />
            <input
              type={showPw ? "text" : "password"}
              placeholder="New password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (error) setError(null);
              }}
              className="flex-1 bg-transparent py-3 text-body text-ink placeholder:text-ink-3 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowPw((v) => !v)}
              aria-label={showPw ? "Hide password" : "Show password"}
              className="flex h-8 w-8 items-center justify-center rounded-full text-ink-3 hover:bg-white/8 hover:text-ink"
            >
              {showPw ? <EyeOff size={18} strokeWidth={1.75} /> : <Eye size={18} strokeWidth={1.75} />}
            </button>
          </div>
          <div className="flex items-center gap-2.5 rounded-rmd border border-line bg-surface px-3.5 focus-within:border-line-strong">
            <Lock size={18} strokeWidth={1.75} className="text-ink-3" />
            <input
              type={showPw ? "text" : "password"}
              placeholder="Confirm password"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => {
                setConfirm(e.target.value);
                if (error) setError(null);
              }}
              className="flex-1 bg-transparent py-3 text-body text-ink placeholder:text-ink-3 focus:outline-none"
            />
          </div>
          {error && <p className="px-1 text-caption text-like">{error}</p>}
          <Button type="submit" fullWidth size="lg" disabled={loading}>
            {loading ? "Updating..." : "Update password"}
          </Button>
        </form>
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
