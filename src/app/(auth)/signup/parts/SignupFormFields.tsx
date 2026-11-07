"use client";

import type { Dispatch, SetStateAction } from "react";
import Link from "next/link";
import { User, Mail, Lock, Eye, EyeOff, Check, AtSign } from "lucide-react";
import { Turnstile } from "@/lib/ui/Turnstile";
import { Field } from "@/features/auth/AuthShared";
import { PasswordChecklist } from "@/components/auth/PasswordChecklist";
import { suggestUsernames } from "@/features/auth/onboarding/suggestions";
import type { UsernameAvailability } from "@/hooks/useUsernameAvailability";
import { USERNAME_PATTERN } from "@/lib/validate";

export type SignupFormErrors = {
  name?: string;
  username?: string;
  email?: string;
  password?: string;
  confirm?: string;
  terms?: string;
  form?: string;
};

export function SignupFormFields({
  name,
  username,
  email,
  password,
  confirm,
  terms,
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
  setShowPw: Dispatch<SetStateAction<boolean>>;
  setShowConfirm: Dispatch<SetStateAction<boolean>>;
  clearError: (key: keyof SignupFormErrors) => void;
  submit: (e: React.FormEvent) => void;
  setTurnstileToken: (token: string | null) => void;
  t: Record<string, string>;
}) {
  const suggestions =
    !errors.username && availability.taken ? suggestUsernames(username) : [];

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
            {t["auth.terms_and"]}
            <Link href="/privacy" onClick={(e) => e.stopPropagation()}>
              {t["auth.terms_privacy"]}
            </Link>
          </span>
        </label>
        {errors.terms && <p className="au-fieldError" role="alert">{errors.terms}</p>}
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
