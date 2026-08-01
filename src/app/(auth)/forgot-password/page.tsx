"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Mail, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { resetPassword } from "@/lib/supabase/actions";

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
      <main className="flex min-h-[100dvh] flex-col items-center justify-center gap-3 bg-bg px-6 text-center">
        <h1 className="text-display text-ink">Check your email</h1>
        <p className="text-body text-ink-2">
          If an account exists for <span className="text-ink">{email}</span>, {"we've"} sent password reset instructions. Please check your inbox.
        </p>
        <p className="text-caption text-ink-3">The link expires in 1 hour.</p>
        <Link href="/login" className="mt-4 text-caption font-semibold text-accent">
          Back to sign in
        </Link>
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
          onClick={() => router.back()}
          aria-label="Back"
          className="flex h-9 w-9 items-center justify-center rounded-full text-ink-2 hover:bg-white/8 hover:text-ink"
        >
          <ArrowLeft size={22} strokeWidth={1.75} />
        </button>
      </header>

      <div className="flex flex-1 flex-col px-6 pt-4">
        <div className="mb-6">
          <h1 className="text-display tracking-tight text-ink">Reset password</h1>
          <p className="mt-2 text-body text-ink-2">
            Enter the email tied to your account.
          </p>
        </div>

        <form onSubmit={submit} noValidate className="flex flex-col gap-3">
          <div className="flex items-center gap-2.5 rounded-rmd border border-line bg-surface px-3.5 focus-within:border-line-strong">
            <Mail size={18} strokeWidth={1.75} className="text-ink-3" />
            <input
              type="email"
              placeholder="Email"
              autoComplete="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (error) setError(null);
              }}
              className="flex-1 bg-transparent py-3 text-body text-ink placeholder:text-ink-3 focus:outline-none"
            />
          </div>
          {error && <p className="px-1 text-caption text-like">{error}</p>}
          <Button type="submit" fullWidth size="lg" disabled={loading}>
            {loading ? "Sending..." : "Send reset link"}
          </Button>
        </form>
      </div>
    </main>
  );
}
