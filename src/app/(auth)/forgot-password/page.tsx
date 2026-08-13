"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Mail } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { AuthShell } from "@/components/auth/AuthShell";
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
        <Link href="/login" className="mt-4 text-caption font-semibold text-ink">
          Back to sign in
        </Link>
      </main>
    );
  }

  return (
    <AuthShell
      title="Reset password"
      subhead="Enter the email tied to your account."
      showBack
      onBack={() => router.back()}
    >
      <form onSubmit={submit} noValidate className="flex flex-col gap-3">
        <div className="flex items-center gap-2.5 rounded-rmd border border-line bg-surface px-3.5 focus-within:border-line-strong">
          <Mail size={20} strokeWidth={1.75} className="text-ink-3" />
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
    </AuthShell>
  );
}
