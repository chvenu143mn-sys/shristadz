"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { useApp } from "@/store";
import { useToast } from "@/lib/ui/Toast";
import { signUpWithPassword, signInWithGoogle } from "@/lib/supabase/actions";
import { firstUnmetRule, isCommonPassword, COMMON_PASSWORD_ERROR } from "@/lib/password-policy";
import { USERNAME_PATTERN } from "@/lib/validate";
import { resolvePostAuthDestination } from "@/lib/supabase/flow-actions";
import { REFERRAL_CODE_KEY } from "@/components/landing/ReferralCapture";
import { AuthFooter } from "@/components/auth/AuthFooter";
import { useContent } from "@/lib/use-content";
import { ADULT_AGE, MIN_SIGNUP_AGE } from "@/lib/legal-constants";
import { SignupFormFields } from "./SignupFormFields";
import { claimReferral, EMAIL_RE, GoogleIcon, AuthBrand } from "@/features/auth/AuthShared";
import { useUsernameAvailability } from "@/hooks/useUsernameAvailability";
import { recordSignupAcceptances } from "@/features/legal/signup-acceptances";
import { trackEvent } from "@/services/analytics";

export function CreateAccount({ onForgot }: { onForgot: () => void }) {
  const params = useSearchParams();
  const refParam = params.get("ref");
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [terms, setTerms] = useState(false);
  const [birthDay, setBirthDay] = useState("");
  const [birthMonth, setBirthMonth] = useState("");
  const [birthYear, setBirthYear] = useState("");
  const [guardianConsent, setGuardianConsent] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [errors, setErrors] = useState<{
    name?: string;
    username?: string;
    email?: string;
    password?: string;
    confirm?: string;
    terms?: string;
    birth?: string;
    guardian?: string;
    form?: string;
  }>({});
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const router = useRouter();
  const { signIn } = useApp();
  const { toast } = useToast();
  const availability = useUsernameAvailability(username);
  const { entries: t } = useContent({
    "auth.back_label": "Back",
    "auth.signup.title": "Create account",
    "auth.signup.subtitle": "Join Getnayi to discover products worth your money.",
    "auth.signup.or_sign_up": "or sign up with",
    "auth.google_continue": "Continue with Google",
    "auth.forgot_link": "Forgot password?",
    "auth.name_placeholder": "Full name",
    "auth.username_placeholder": "Username",
    "auth.username_hint": "Lowercase, numbers, underscores (3-30 chars)",
    "auth.email_placeholder": "Email address",
    "auth.password_placeholder": "Password",
    "auth.confirm_password_placeholder": "Confirm password",
    "auth.signup.create_button": "Create Account",
    "auth.terms_prefix": "I agree to the ",
    "auth.terms_service": "Terms of Service",
    "auth.terms_sep": ", ",
    "auth.terms_community": "Community Guidelines",
    "auth.terms_copyright": "Content & Copyright Policy",
    "auth.terms_privacy": "Privacy Policy",
    "auth.terms_cookie": "Cookie Policy",
    "auth.terms_grievance": "Grievance Policy",
    "auth.terms_notice_prefix": "By creating an account, you acknowledge our ",
    "auth.terms_notice_mid": ", ",
    "auth.terms_notice_and": ", and ",
    "auth.terms_notice_suffix": " under India's Digital Personal Data Protection Act, 2023. You can manage your privacy preferences, withdraw consent, or delete your account at any time in Settings.",
    "auth.availability.checking": "Checking availability…",
    "auth.show_password": "Show password",
    "auth.hide_password": "Hide password",
    "auth.error.name_required": "Enter your name.",
    "auth.error.username_required": "Choose a username.",
    "auth.error.username_pattern": "Lowercase, numbers, underscores only (3-30 chars).",
    "auth.error.username_taken": "That username is already taken.",
    "auth.error.email_required": "Enter your email address.",
    "auth.error.email_invalid": "That doesn't look like a valid email address.",
    "auth.error.passwords_mismatch": "Passwords don't match.",
    "auth.error.terms_required": "Agree to the Terms and Privacy Policy to continue.",
    "auth.error.birth_required": "Enter your date of birth.",
    "auth.error.birth_under13": "Getnayi is only for people aged 13 and older.",
    "auth.error.guardian_required": "A parent or guardian must consent to your use of Getnayi.",
    "auth.dob_label": "Date of birth",
    "auth.dob_day": "Day",
    "auth.dob_month": "Month",
    "auth.dob_year": "Year",
    "auth.guardian_label": "My parent or guardian has reviewed Getnayi's Terms and Privacy Policy and consents to my use of the app.",
    "auth.toast.welcome": "Welcome to Getnayi",
  });

  const clearError = (key: keyof typeof errors) =>
    setErrors((p) => (p[key] ? { ...p, [key]: undefined } : p));

  const signupAge = (): number | null => {
    if (!birthDay || !birthMonth || !birthYear) return null;
    const d = new Date(Date.UTC(Number(birthYear), Number(birthMonth) - 1, Number(birthDay)));
    if (
      d.getUTCFullYear() !== Number(birthYear) ||
      d.getUTCMonth() !== Number(birthMonth) - 1 ||
      d.getUTCDate() !== Number(birthDay)
    ) {
      return null;
    }
    const now = new Date();
    let age = now.getUTCFullYear() - d.getUTCFullYear();
    const m = now.getUTCMonth() - d.getUTCMonth();
    if (m < 0 || (m === 0 && now.getUTCDate() < d.getUTCDate())) age--;
    return age;
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    if (!name.trim()) next.name = t["auth.error.name_required"];
    if (!username.trim()) next.username = t["auth.error.username_required"];
    else if (!USERNAME_PATTERN.test(username.trim().toLowerCase())) next.username = t["auth.error.username_pattern"];
    else if (availability.taken) next.username = availability.message || t["auth.error.username_taken"];
    if (!email.trim()) next.email = t["auth.error.email_required"];
    else if (!EMAIL_RE.test(email.trim())) next.email = t["auth.error.email_invalid"];
    const unmetPw = firstUnmetRule(password);
    if (unmetPw) next.password = unmetPw;
    else if (isCommonPassword(password)) next.password = COMMON_PASSWORD_ERROR;
    if (confirm !== password) next.confirm = t["auth.error.passwords_mismatch"];
    if (!terms) next.terms = t["auth.error.terms_required"];
    const age = signupAge();
    if (age === null) next.birth = t["auth.error.birth_required"];
    if (age !== null && age < MIN_SIGNUP_AGE) next.birth = t["auth.error.birth_under13"];
    if (age !== null && age < ADULT_AGE && !guardianConsent) next.guardian = t["auth.error.guardian_required"];
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    setLoading(true);
    const fd = new FormData();
    fd.set("name", name.trim());
    fd.set("username", username.trim().toLowerCase());
    fd.set("email", email.trim());
    fd.set("password", password);
    fd.set("birthDay", birthDay);
    fd.set("birthMonth", birthMonth);
    fd.set("birthYear", birthYear);
    fd.set("guardianConsent", guardianConsent ? "true" : "");
    fd.set("turnstileToken", turnstileToken ?? "");
    let result: Awaited<ReturnType<typeof signUpWithPassword>>;
    try {
      result = await signUpWithPassword({}, fd);
    } catch {
      setErrors({ form: "Network error - check your connection and try again." });
      return;
    } finally {
      setLoading(false);
    }
    if (result?.requiresEmailConfirmation) {
      trackEvent({ name: "signup_submitted", properties: { method: "email" } });
      if (refParam) {
        try {
          localStorage.setItem(REFERRAL_CODE_KEY, refParam.toUpperCase());
        } catch {
          // Referral attribution is best-effort: private-mode or quota-blocked storage must not block email signup.
        }
      }
      // GoTrue accepted the request; delivery is asynchronous. Route to the
      // verify screen (preserving the email) which explains next steps and
      // offers resend — never claim a particular email was delivered.
      router.replace(`/auth/verify-email?email=${encodeURIComponent(email.trim())}`);
      return;
    }
    if (result?.error) {
      setErrors({ form: result.error });
      return;
    }
    if (result?.success) {
      signIn(name.trim());
      if (terms) void recordSignupAcceptances();
      void claimReferral(refParam);
      trackEvent({ name: "signup_completed", properties: { method: "email" } });
      toast(t["auth.toast.welcome"]);
      // Username was collected at signup, so the user goes straight to /feed.
      const destination = await resolvePostAuthDestination(null);
      router.replace(destination);
      router.refresh();
    }
  };

  const google = async () => {
    setGoogleLoading(true);
    try {
      trackEvent({ name: "signup_submitted", properties: { method: "google" } });
      if (refParam) {
        try {
          localStorage.setItem(REFERRAL_CODE_KEY, refParam.toUpperCase());
        } catch {
          // Same best-effort referral stash on the Google path  -  the account already exists by this point.
        }
      }
      await signInWithGoogle();
    } finally {
      setGoogleLoading(false);
    }
  };

  const back = () => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
    } else {
      router.push("/login");
    }
  };

  return (
    <main className="au-root">
      <div className="au-backRow">
        <button type="button" onClick={back} aria-label={t["auth.back_label"]} className="au-backBtn">
          <ChevronLeft size={22} strokeWidth={2} />
        </button>
      </div>
      <div className="au-outer">
        <div className="au-shell">
          <div className="au-header">
            <AuthBrand />
            <h1 className="au-title">{t["auth.signup.title"]}</h1>
            <p className="au-sub">{t["auth.signup.subtitle"]}</p>
          </div>

          <SignupFormFields
            name={name}
            username={username}
            email={email}
            password={password}
            confirm={confirm}
            terms={terms}
            birthDay={birthDay}
            birthMonth={birthMonth}
            birthYear={birthYear}
            guardianConsent={guardianConsent}
            showPw={showPw}
            showConfirm={showConfirm}
            errors={errors}
            loading={loading}
            googleLoading={googleLoading}
            availability={availability}
            setName={setName}
            setUsername={setUsername}
            setEmail={setEmail}
            setPassword={setPassword}
            setConfirm={setConfirm}
            setTerms={setTerms}
            setBirthDay={setBirthDay}
            setBirthMonth={setBirthMonth}
            setBirthYear={setBirthYear}
            setGuardianConsent={setGuardianConsent}
            setShowPw={setShowPw}
            setShowConfirm={setShowConfirm}
            clearError={clearError}
            submit={submit}
            setTurnstileToken={setTurnstileToken}
            t={t}
          />

          <div className="au-divider">
            <span className="au-dividerLine" />
            <span className="au-dividerText">{t["auth.signup.or_sign_up"]}</span>
            <span className="au-dividerLine" />
          </div>

          <button
            type="button"
            onClick={google}
            disabled={googleLoading || loading}
            className="au-btn au-btn--secondary au-btnCenter"
            style={{ borderRadius: "var(--radius-full)", gap: "10px" }}
          >
            <GoogleIcon />
            {googleLoading ? "Connecting..." : t["auth.google_continue"]}
          </button>

          <button type="button" onClick={onForgot} className="au-link" style={{ marginTop: "16px" }}>
            {t["auth.forgot_link"]}
          </button>

          <AuthFooter mode="signup" />
        </div>
      </div>
    </main>
  );
}
