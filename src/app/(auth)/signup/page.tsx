"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { User, Mail, Lock, Eye, EyeOff, ArrowLeft, Check } from "lucide-react";
import { useApp } from "@/store";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { signUpWithPassword, resetPassword, signInWithGoogle } from "@/lib/supabase/actions";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Mode = "create" | "forgot";

export default function SignupPage() {
  return (
    <Suspense>
      <SignupPageInner />
    </Suspense>
  );
}

function SignupPageInner() {
  const params = useSearchParams();
  const [mode, setMode] = useState<Mode>(params.get("mode") === "forgot" ? "forgot" : "create");

  return mode === "create" ? (
    <CreateAccount onForgot={() => setMode("forgot")} />
  ) : (
    <ForgotPassword onBack={() => setMode("create")} />
  );
}

function CreateAccount({ onForgot }: { onForgot: () => void }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [terms, setTerms] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [errors, setErrors] = useState<{
    name?: string;
    email?: string;
    password?: string;
    confirm?: string;
    terms?: string;
    form?: string;
  }>({});
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const router = useRouter();
  const { signIn } = useApp();
  const { toast } = useToast();

  const clearError = (key: keyof typeof errors) =>
    setErrors((p) => (p[key] ? { ...p, [key]: undefined } : p));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    if (!name.trim()) next.name = "Enter your name.";
    if (!email.trim()) next.email = "Enter your email address.";
    else if (!EMAIL_RE.test(email.trim())) next.email = "That doesn't look like a valid email address.";
    if (password.length < 8) next.password = "Use at least 8 characters.";
    if (confirm !== password) next.confirm = "Passwords don't match.";
    if (!terms) next.terms = "Agree to the Terms and Privacy Policy to continue.";
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    setLoading(true);
    const fd = new FormData();
    fd.set("name", name.trim());
    fd.set("email", email.trim());
    fd.set("password", password);
    const result = await signUpWithPassword({}, fd);
    setLoading(false);
    if (result?.requiresEmailConfirmation) {
      toast("Check your email to confirm your account, then sign in.");
      router.replace("/login");
      return;
    }
    if (result?.error) {
      setErrors({ form: result.error });
      return;
    }
    if (result?.success) {
      signIn(name.trim());
      toast("Welcome to Getnayi");
      router.replace("/feed");
    }
  };

  const google = async () => {
    setGoogleLoading(true);
    await signInWithGoogle();
  };

  const back = () => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
    } else {
      router.push("/login");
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
          <h1 className="text-display tracking-tight text-ink">Create account</h1>
          <p className="mt-2 text-body text-ink-2">
            Join Getnayi to discover products worth your money.
          </p>
        </div>

        <form onSubmit={submit} noValidate className="flex flex-col gap-3">
          <Field
            icon={<User size={20} strokeWidth={1.75} className="text-ink-3" />}
            type="text"
            placeholder="Name"
            autoComplete="name"
            value={name}
            onChange={(v) => {
              setName(v);
              clearError("name");
            }}
            error={errors.name}
          />
          <Field
            icon={<Mail size={20} strokeWidth={1.75} className="text-ink-3" />}
            type="email"
            placeholder="Email"
            autoComplete="email"
            value={email}
            onChange={(v) => {
              setEmail(v);
              clearError("email");
            }}
            error={errors.email}
          />
          <Field
            icon={<Lock size={20} strokeWidth={1.75} className="text-ink-3" />}
            type={showPw ? "text" : "password"}
            placeholder="Password"
            autoComplete="new-password"
            value={password}
            onChange={(v) => {
              setPassword(v);
              clearError("password");
              if (errors.confirm && v === confirm) clearError("confirm");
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
          <Field
            icon={<Lock size={20} strokeWidth={1.75} className="text-ink-3" />}
            type={showConfirm ? "text" : "password"}
            placeholder="Confirm password"
            autoComplete="new-password"
            value={confirm}
            onChange={(v) => {
              setConfirm(v);
              clearError("confirm");
            }}
            error={errors.confirm}
            trailing={
              <button
                type="button"
                onClick={() => setShowConfirm((v) => !v)}
                aria-label={showConfirm ? "Hide password" : "Show password"}
                className="flex h-11 w-11 items-center justify-center rounded-full text-ink-3 transition-colors duration-state ease-calm hover:bg-white/8 hover:text-ink active:bg-white/12"
              >
                {showConfirm ? <EyeOff size={20} strokeWidth={1.75} /> : <Eye size={20} strokeWidth={1.75} />}
              </button>
            }
          />

          <div className="mt-1">
            <label className="flex cursor-pointer items-start gap-3 rounded-rsm px-1 py-1">
              <input
                type="checkbox"
                checked={terms}
                onChange={(e) => {
                  setTerms(e.target.checked);
                  if (e.target.checked) clearError("terms");
                }}
                className="sr-only"
              />
              <span
                aria-hidden="true"
                className={
                  "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-rsm border transition-colors duration-state ease-calm " +
                  (terms ? "border-ink bg-ink" : errors.terms ? "border-like" : "border-line-strong")
                }
              >
                {terms && <Check size={16} strokeWidth={2} className="text-bg" />}
              </span>
              <span className="text-caption text-ink-2">
                I agree to the{" "}
                <Link
                  href="/legal/terms-of-service"
                  onClick={(e) => e.stopPropagation()}
                  className="rounded-rsm px-1 py-0.5 font-semibold text-ink transition-opacity duration-state ease-calm hover:opacity-70"
                >
                  Terms of Service
                </Link>{" "}
                and{" "}
                <Link
                  href="/legal/privacy-policy"
                  onClick={(e) => e.stopPropagation()}
                  className="rounded-rsm px-1 py-0.5 font-semibold text-ink transition-opacity duration-state ease-calm hover:opacity-70"
                >
                  Privacy Policy
                </Link>
              </span>
            </label>
            {errors.terms && <p className="mt-1.5 px-1 text-caption text-like">{errors.terms}</p>}
          </div>

          {errors.form && <p className="px-1 text-caption text-like">{errors.form}</p>}

          <Button type="submit" size="lg" disabled={loading || googleLoading} className="mx-auto mt-2 w-72">
            {loading ? "Creating account..." : "Create account"}
          </Button>
        </form>

        <div className="my-5 flex items-center gap-3">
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
          onClick={onForgot}
          className="mt-4 self-center rounded-rsm px-1 py-0.5 text-caption font-semibold text-ink-2 transition-colors duration-state ease-calm hover:text-ink"
        >
          Forgot password?
        </button>

        <p className="mt-6 text-center text-caption text-ink-3">
          Already have an account?{" "}
          <Link
            href="/login"
            className="rounded-rsm px-1 py-0.5 font-semibold text-ink transition-opacity duration-state ease-calm hover:opacity-70"
          >
            Sign in
          </Link>
        </p>
      </div>
    </main>
  );
}

function ForgotPassword({ onBack }: { onBack: () => void }) {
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
    <main className="flex min-h-[100dvh] flex-col bg-bg">
      <header
        className="flex items-center px-2 py-2.5"
        style={{ paddingTop: "calc(10px + env(safe-area-inset-top))" }}
      >
        <button
          type="button"
          onClick={onBack}
          aria-label="Back"
          className="flex h-11 w-11 items-center justify-center rounded-full text-ink-2 transition-colors duration-state ease-calm hover:bg-white/8 hover:text-ink active:bg-white/12"
        >
          <ArrowLeft size={24} strokeWidth={1.75} />
        </button>
      </header>

      <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-6 pt-4">
        {sent ? (
          <div className="animate-fade-in">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-surface-2 text-ink">
              <Check size={24} strokeWidth={2} />
            </div>
            <h1 className="mt-5 text-display tracking-tight text-ink">Check your email</h1>
            <p className="mt-2 text-body text-ink-2">
              We sent a password reset link to{" "}
              <span className="font-semibold text-ink">{email.trim()}</span>. Follow the link to
              set a new password.
            </p>
            <p className="mt-4 text-caption text-ink-3">
              No email yet? Check your spam folder.
            </p>
            <Button size="lg" onClick={onBack} className="mx-auto mt-6 w-72">
              Back to create account
            </Button>
            <p className="mt-6 text-center text-caption text-ink-3">
              Remembered it?{" "}
              <Link
                href="/login"
                className="rounded-rsm px-1 py-0.5 font-semibold text-ink transition-opacity duration-state ease-calm hover:opacity-70"
              >
                Sign in
              </Link>
            </p>
          </div>
        ) : (
          <>
            <div className="mb-6">
              <h1 className="text-display tracking-tight text-ink">Forgot password</h1>
              <p className="mt-2 text-body text-ink-2">
                Enter the email on your account and we&rsquo;ll send you a reset link.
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
                  if (error) setError(undefined);
                }}
                error={error}
              />
              <Button type="submit" size="lg" disabled={loading} className="mx-auto mt-2 w-72">
                {loading ? "Sending link..." : "Send reset link"}
              </Button>
            </form>

            <p className="mt-6 text-center text-caption text-ink-3">
              Already have an account?{" "}
              <Link
                href="/login"
                className="rounded-rsm px-1 py-0.5 font-semibold text-ink transition-opacity duration-state ease-calm hover:opacity-70"
              >
                Sign in
              </Link>
            </p>
          </>
        )}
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
