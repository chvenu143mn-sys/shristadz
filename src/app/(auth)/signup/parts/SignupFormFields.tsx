"use client";

import type { Dispatch, SetStateAction } from "react";
import Link from "next/link";
import { User, Mail, Lock, Eye, EyeOff, Check, AtSign } from "lucide-react";
import { Turnstile } from "@/lib/ui/Turnstile";
import { Field } from "@/features/auth/AuthShared";
import { PasswordChecklist } from "@/components/auth/PasswordChecklist";
import { suggestUsernames } from "@/features/auth/onboarding/suggestions";
import type { UsernameAvailability } from "@/hooks/useUsernameAvailability";
import { ADULT_AGE } from "@/lib/legal-constants";
import { USERNAME_PATTERN } from "@/lib/validate";

export type SignupFormErrors = {
  name?: string;
  username?: string;
  email?: string;
  password?: string;
  confirm?: string;
  terms?: string;
  birth?: string;
  guardian?: string;
  form?: string;
};

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

export function SignupFormFields({
  name,
  username,
  email,
  password,
  confirm,
  terms,
  birthDay,
  birthMonth,
  birthYear,
  guardianConsent,
  showPw,
  showConfirm,
  errors,
  loading,
  googleLoading,
  availability,
  setName,
  setUsername,
  setEmail,
  setPassword,
  setConfirm,
  setTerms,
  setBirthDay,
  setBirthMonth,
  setBirthYear,
  setGuardianConsent,
  setShowPw,
  setShowConfirm,
  clearError,
  submit,
  setTurnstileToken,
  t,
}: {
  name: string;
  username: string;
  email: string;
  password: string;
  confirm: string;
  terms: boolean;
  birthDay: string;
  birthMonth: string;
  birthYear: string;
  guardianConsent: boolean;
  showPw: boolean;
  showConfirm: boolean;
  errors: SignupFormErrors;
  loading: boolean;
  googleLoading: boolean;
  availability: UsernameAvailability;
  setName: Dispatch<SetStateAction<string>>;
  setUsername: Dispatch<SetStateAction<string>>;
  setEmail: Dispatch<SetStateAction<string>>;
  setPassword: Dispatch<SetStateAction<string>>;
  setConfirm: Dispatch<SetStateAction<string>>;
  setTerms: Dispatch<SetStateAction<boolean>>;
  setBirthDay: Dispatch<SetStateAction<string>>;
  setBirthMonth: Dispatch<SetStateAction<string>>;
  setBirthYear: Dispatch<SetStateAction<string>>;
  setGuardianConsent: Dispatch<SetStateAction<boolean>>;
  setShowPw: Dispatch<SetStateAction<boolean>>;
  setShowConfirm: Dispatch<SetStateAction<boolean>>;
  clearError: (key: keyof SignupFormErrors) => void;
  submit: (e: React.FormEvent) => void;
  setTurnstileToken: (token: string | null) => void;
  t: Record<string, string>;
}) {
  const suggestions =
    !errors.username && availability.taken ? suggestUsernames(username) : [];

  const dobAge = (): number | null => {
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
  const age = dobAge();
  const isMinorTeen = age !== null && age < ADULT_AGE;
  const currentYear = new Date().getUTCFullYear();

  return (
    <form onSubmit={submit} noValidate className="au-form">
      <Field
        icon={<User size={20} strokeWidth={1.75} />}
        type="text"
        placeholder={t["auth.name_placeholder"]}
        autoComplete="name"
        name="name"
        value={name}
        onChange={(v) => {
          setName(v);
          clearError("name");
        }}
        error={errors.name}
      />
      <Field
        icon={<AtSign size={20} strokeWidth={1.75} />}
        type="text"
        placeholder={t["auth.username_placeholder"]}
        autoComplete="username"
        name="username"
        value={username}
        onChange={(v) => {
          const normalized = v.toLowerCase();
          setUsername(normalized);
          clearError("username");
        }}
        error={errors.username}
        maxLength={30}
        helper={
          availability.checking
            ? t["auth.availability.checking"]
            : availability.message ||
              (username && USERNAME_PATTERN.test(username) ? t["auth.availability.checking"] : t["auth.username_hint"])
        }
        helperTone={
          !errors.username && !availability.checking
            ? availability.taken
              ? "danger"
              : availability.available === true && username.trim() !== ""
                ? "ok"
                : undefined
            : undefined
        }
      />
      {suggestions.length > 0 && (
        <div className="au-sugRow">
          {suggestions.map((s) => (
            <button
              key={s}
              type="button"
              className="au-sugChip"
              onClick={() => {
                setUsername(s);
                clearError("username");
              }}
            >
              @{s}
            </button>
          ))}
        </div>
      )}
      <Field
        icon={<Mail size={20} strokeWidth={1.75} />}
        type="email"
        placeholder={t["auth.email_placeholder"]}
        autoComplete="email"
        inputMode="email"
        enterKeyHint="next"
        name="email"
        value={email}
        onChange={(v) => {
          setEmail(v);
          clearError("email");
        }}
        error={errors.email}
        maskSensitive
      />
      <Field
        icon={<Lock size={20} strokeWidth={1.75} />}
        type={showPw ? "text" : "password"}
        placeholder={t["auth.password_placeholder"]}
        autoComplete="new-password"
        name="password"
        value={password}
        onChange={(v) => {
          setPassword(v);
          clearError("password");
          if (errors.confirm && v === confirm) clearError("confirm");
        }}
        error={errors.password}
        maskSensitive
        trailing={
          <button
            type="button"
            onClick={() => setShowPw((v) => !v)}
            aria-label={showPw ? t["auth.hide_password"] : t["auth.show_password"]}
            className="au-iconBtn"
          >
            {showPw ? <EyeOff size={20} strokeWidth={1.75} /> : <Eye size={20} strokeWidth={1.75} />}
          </button>
        }
      />
      {password && <PasswordChecklist password={password} />}
      <Field
        icon={<Lock size={20} strokeWidth={1.75} />}
        type={showConfirm ? "text" : "password"}
        placeholder={t["auth.confirm_password_placeholder"]}
        autoComplete="new-password"
        name="confirm-password"
        value={confirm}
        onChange={(v) => {
          setConfirm(v);
          clearError("confirm");
        }}
        error={errors.confirm}
        maskSensitive
        trailing={
          <button
            type="button"
            onClick={() => setShowConfirm((v) => !v)}
            aria-label={showConfirm ? t["auth.hide_password"] : t["auth.show_password"]}
            className="au-iconBtn"
          >
            {showConfirm ? <EyeOff size={20} strokeWidth={1.75} /> : <Eye size={20} strokeWidth={1.75} />}
          </button>
        }
      />

      <div style={{ marginTop: "12px" }}>
        <span
          style={{
            display: "block",
            fontSize: 13,
            marginBottom: 6,
            color: "var(--sh-ink2)",
          }}
        >
          {t["auth.dob_label"]}
        </span>
        <div style={{ display: "flex", gap: 8 }}>
          <select
            className="au-input"
            value={birthDay}
            aria-label={t["auth.dob_day"]}
            style={{ flex: 1, minWidth: 0 }}
            onChange={(e) => {
              setBirthDay(e.target.value);
              clearError("birth");
            }}
          >
            <option value="">{t["auth.dob_day"]}</option>
            {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
          <select
            className="au-input"
            value={birthMonth}
            aria-label={t["auth.dob_month"]}
            style={{ flex: 1.4, minWidth: 0 }}
            onChange={(e) => {
              setBirthMonth(e.target.value);
              clearError("birth");
            }}
          >
            <option value="">{t["auth.dob_month"]}</option>
            {MONTHS.map((m, i) => (
              <option key={m} value={i + 1}>
                {m}
              </option>
            ))}
          </select>
          <select
            className="au-input"
            value={birthYear}
            aria-label={t["auth.dob_year"]}
            style={{ flex: 1, minWidth: 0 }}
            onChange={(e) => {
              setBirthYear(e.target.value);
              clearError("birth");
            }}
          >
            <option value="">{t["auth.dob_year"]}</option>
            {Array.from({ length: 101 }, (_, i) => currentYear - i).map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>
        {errors.birth && <p className="au-fieldError" role="alert">{errors.birth}</p>}
        {isMinorTeen && (
          <>
            <label className="au-checkboxRow" style={{ marginTop: 10 }}>
              <input
                type="checkbox"
                checked={guardianConsent}
                onChange={(e) => {
                  setGuardianConsent(e.target.checked);
                  if (e.target.checked) clearError("guardian");
                }}
                style={{
                  position: "absolute",
                  width: "1px",
                  height: "1px",
                  margin: "-1px",
                  overflow: "hidden",
                  clip: "rect(0,0,0,0)",
                  border: 0,
                  padding: 0,
                }}
              />
              <span
                aria-hidden="true"
                className={
                  guardianConsent
                    ? "au-checkboxBox au-checkboxBox--checked"
                    : errors.guardian
                      ? "au-checkboxBox au-checkboxBox--error"
                      : "au-checkboxBox"
                }
              >
                {guardianConsent && <Check size={16} strokeWidth={2} />}
              </span>
              <span className="au-checkboxText">{t["auth.guardian_label"]}</span>
            </label>
            {errors.guardian && <p className="au-fieldError" role="alert">{errors.guardian}</p>}
          </>
        )}
      </div>

      <div style={{ marginTop: "4px" }}>
        <label className="au-checkboxRow">
          <input
            type="checkbox"
            checked={terms}
            onChange={(e) => {
              setTerms(e.target.checked);
              if (e.target.checked) clearError("terms");
            }}
            style={{
              position: "absolute",
              width: "1px",
              height: "1px",
              margin: "-1px",
              overflow: "hidden",
              clip: "rect(0,0,0,0)",
              border: 0,
              padding: 0,
            }}
          />
          <span
            aria-hidden="true"
            className={
              terms
                ? "au-checkboxBox au-checkboxBox--checked"
                : errors.terms
                  ? "au-checkboxBox au-checkboxBox--error"
                  : "au-checkboxBox"
            }
          >
            {terms && <Check size={16} strokeWidth={2} />}
          </span>
          <span className="au-checkboxText">
            {t["auth.terms_prefix"]}
            <Link href="/legal/terms" onClick={(e) => e.stopPropagation()}>
              {t["auth.terms_service"]}
            </Link>
            {t["auth.terms_sep"]}
            <Link href="/legal/guidelines" onClick={(e) => e.stopPropagation()}>
              {t["auth.terms_community"]}
            </Link>
            {t["auth.terms_sep"]}
            <Link href="/legal/content-copyright-policy" onClick={(e) => e.stopPropagation()}>
              {t["auth.terms_copyright"]}
            </Link>
          </span>
        </label>
        {errors.terms && <p className="au-fieldError" role="alert">{errors.terms}</p>}
        <p className="au-termsNotice">
          {t["auth.terms_notice_prefix"]}
          <Link href="/privacy" onClick={(e) => e.stopPropagation()}>
            {t["auth.terms_privacy"]}
          </Link>
          {t["auth.terms_notice_mid"]}
          <Link href="/legal/cookies" onClick={(e) => e.stopPropagation()}>
            {t["auth.terms_cookie"]}
          </Link>
          {t["auth.terms_notice_and"]}
          <Link href="/legal/grievance-policy" onClick={(e) => e.stopPropagation()}>
            {t["auth.terms_grievance"]}
          </Link>
          {t["auth.terms_notice_suffix"]}
        </p>
      </div>

      {errors.form && <p className="au-error" role="alert">{errors.form}</p>}

      <Turnstile onToken={setTurnstileToken} />

      <button
        type="submit"
        disabled={loading || googleLoading}
        className="au-btn au-btn--primary au-btnCenter"
        style={{ marginTop: "8px" }}
      >
        {loading ? "Creating account..." : t["auth.signup.create_button"]}
      </button>
    </form>
  );
}
