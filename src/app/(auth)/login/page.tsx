"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Mail, Lock, Eye, EyeOff, ArrowLeft } from "lucide-react";
import { useApp } from "@/store";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { signInWithPassword, signInWithGoogle } from "@/lib/supabase/actions";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function LoginPage() {
  return (
    <Suspense fallback={<LoginShell />}>
      <LoginForm />
    </Suspense>
  );
}

function LoginShell({ children }: { children?: React.ReactNode }) {
  return (
    <main className="flex min-h-[100dvh] flex-col bg-bg">
      <header
        className="flex items-center px-2 py-2.5"
        style={{ paddingTop: "calc(10px + env(safe-area-inset-top))" }}
      >
        <span aria-hidden />
      </header>
      {children}
    </main>
  );
}

function LoginForm() {
  const [showPw, setShowPw] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ email?: string; password?: string; form?: string }>({});
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const router = useRouter();
  const searchParams = useSearchParams();
  const { signIn, continueAsGuest } = useApp();
  const { toast } = useToast();

  // Where to go after a successful sign-in. Only allow same-origin paths.
  const rawRedirect = searchParams.get("redirect") ?? "/feed";
  const redirect = rawRedirect.startsWith("/") && !rawRedirect.startsWith("//") ? rawRedirect : "/feed";

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: { email?: string; password?: string } = {};
    if (!email.trim()) next.email = "Enter your email address.";
    else if (!EMAIL_RE.test(email.trim())) next.email = "That doesn't look like a valid email address.";
    if (!password) next.password = "Enter your password.";
    setErrors(next);
    if (next.email || next.password) return;
    setLoading(true);
    const fd = new FormData();
    fd.set("email", email.trim());
    fd.set("password", password);
    const result = await signInWithPassword({}, fd);
    setLoading(false);
    if (result?.error) {
      setErrors({ form: result.error });
      return;
    }
    if (result?.success) {
      signIn(email.split("@")[0]);
      toast("Welcome back");
      router.replace(redirect);
    }
  };

  const google = async () => {
    setGoogleLoading(true);
    await signInWithGoogle(redirect);
  };

  const guest = () => {
    continueAsGuest();
    toast("Browsing as guest");
    router.replace("/feed");
  };

  const back = () => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
    } else {
      router.push("/");
    }
  };

  return (
    <main className="flex min-h-[100dvh] flex-col bg-bg">
      <header
        className="flex items-center px-2 py-2.5"
        style={{ paddingTop: "calc(10px + env(safe-area-inset-top))" }}
      >
        <button
          type="button"
          onClick={back}
          aria-label="Back"
          className="flex h-11 w-11 items-center justify-center rounded-full text-ink-2 transition-colors duration-state ease-calm hover:bg-white/8 hover:text-ink active:bg-white/12"
        >
          <ArrowLeft size={24} strokeWidth={1.75} />
        </button>
      </header>

      <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-6 pt-4">
        <div className="mb-6">
          <h1 className="text-display tracking-tight text-ink">Welcome back</h1>
          <p className="mt-2 text-body text-ink-2">
            Sign in to save videos, follow creators, and shop.
          </p>
        </div>

        <form onSubmit={submit} noValidate className="flex flex-col gap-3">
          <Field
            icon={<Mail size={20} strokeWidth={1.75} className="text-ink-3" />}
            type="email"
            placeholder="Email"
            autoComplete="email"
            value={email}
            onChange={(v) => {
              setEmail(v);
              if (errors.email) setErrors((p) => ({ ...p, email: undefined }));
            }}
            error={errors.email}
          />
          <Field
            icon={<Lock size={20} strokeWidth={1.75} className="text-ink-3" />}
            type={showPw ? "text" : "password"}
            placeholder="Password"
            autoComplete="current-password"
            value={password}
            onChange={(v) => {
              setPassword(v);
              if (errors.password) setErrors((p) => ({ ...p, password: undefined }));
            }}
            error={errors.password}
            trailing={
              <button
                type="button"
                onClick={() => setShowPw((v) => !v)}
                aria-label={showPw ? "Hide password" : "Show password"}
                className="flex h-11 w-11 items-center justify-center rounded-full text-ink-3 transition-colors duration-state ease-calm hover:bg-white/8 hover:text-ink active:bg-white/12"
              >
                {showPw ? <EyeOff size={20} strokeWidth={1.75} /> : <Eye size={20} strokeWidth={1.75} />}
              </button>
            }
          />

          <div className="flex justify-end">
            <Link
              href="/forgot-password"
              className="rounded-rsm px-1 py-0.5 text-caption font-semibold text-ink-2 transition-colors duration-state ease-calm hover:text-ink"
            >
              Forgot password?
            </Link>
          </div>

          {errors.form && <p className="px-1 text-caption text-like">{errors.form}</p>}

          <Button type="submit" size="lg" disabled={loading || googleLoading} className="mx-auto w-72">
            {loading ? "Signing in..." : "Sign in"}
          </Button>
        </form>

        <div className="my-6 flex items-center gap-3">
          <span className="h-px flex-1 bg-line" />
          <span className="text-micro text-ink-3">OR</span>
          <span className="h-px flex-1 bg-line" />
        </div>

        <button
          type="button"
          onClick={google}
          disabled={googleLoading || loading}
          className="mx-auto flex h-48 w-72 items-center justify-center gap-2.5 rounded-full border border-line bg-surface text-label font-semibold text-ink transition-colors duration-state ease-calm hover:bg-surface-2 active:bg-surface disabled:opacity-40"
        >
          <GoogleIcon />
          {googleLoading ? "Connecting..." : "Continue with Google"}
        </button>

        <button
          type="button"
          onClick={guest}
          className="mx-auto mt-3 flex h-48 w-72 items-center justify-center rounded-full border border-line bg-surface text-label text-ink transition-colors duration-state ease-calm hover:bg-surface-2 active:bg-surface"
        >
          Continue as guest
        </button>

        <p className="mt-6 text-center text-caption text-ink-3">
          New to Getnayi?{" "}
          <Link
            href="/signup"
            className="rounded-rsm px-1 py-0.5 font-semibold text-ink transition-opacity duration-state ease-calm hover:opacity-70"
          >
            Create an account
          </Link>
        </p>

        <p className="mb-4 mt-6 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-micro text-ink-3">
          <Link href="/legal/terms-of-service" className="rounded-rsm px-1 py-0.5 transition-colors duration-state ease-calm hover:text-ink">
            Terms
          </Link>
          <span aria-hidden="true">·</span>
          <Link href="/legal/privacy-policy" className="rounded-rsm px-1 py-0.5 transition-colors duration-state ease-calm hover:text-ink">
            Privacy
          </Link>
          <span aria-hidden="true">·</span>
          <Link href="/legal/community-guidelines" className="rounded-rsm px-1 py-0.5 transition-colors duration-state ease-calm hover:text-ink">
            Community Guidelines
          </Link>
        </p>
      </div>
    </main>
  );
}

function Field({
  icon,
  type,
  placeholder,
  autoComplete,
  value,
  onChange,
  error,
  trailing,
}: {
  icon: React.ReactNode;
  type: string;
  placeholder: string;
  autoComplete?: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
  trailing?: React.ReactNode;
}) {
  return (
    <div>
      <div
        className={
          "flex items-center gap-2.5 rounded-rmd border bg-surface px-3.5 transition-colors duration-state ease-calm " +
          (error ? "border-like" : "border-line focus-within:border-line-strong")
        }
      >
        {icon}
        <input
          type={type}
          placeholder={placeholder}
          autoComplete={autoComplete}
          value={value}
          aria-invalid={!!error}
          spellCheck={false}
          onChange={(e) => onChange(e.target.value)}
          className="flex-1 bg-transparent py-3 text-body text-ink placeholder:text-ink-3 focus:outline-none"
        />
        {trailing}
      </div>
      {error && <p className="mt-1.5 px-1 text-caption text-like">{error}</p>}
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62Z"
      />
      <path
        fill="#34A853"
        d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18Z"
      />
      <path
        fill="#FBBC05"
        d="M3.97 10.72a5.41 5.41 0 0 1 0-3.44V4.95H.96a9 9 0 0 0 0 8.1l3.01-2.33Z"
      />
      <path
        fill="#EA4335"
        d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.59C13.47.9 11.43 0 9 0A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58Z"
      />
    </svg>
  );
}
