"use client";

import { useState } from "react";
import Link from "next/link";
import {
  MailIcon,
  LockIcon,
  UnlockIcon,
  EyeIcon,
  EyeOffIcon,
  UserIcon,
  AtIcon,
  ArrowRightIcon,
  ArrowLeftIcon,
  MonitorIcon,
  SmartphoneIcon,
  ShieldIcon,
  KeyIcon,
  CalendarIcon,
  PauseIcon,
  CheckIcon,
  ClockIcon,
  WarningIcon,
  InfoIcon,
  GoogleIcon,
} from "./AuthIcons";

export type AuthVariant =
  | "login"
  | "login-otp"
  | "signup"
  | "forgot"
  | "reset"
  | "verify"
  | "email-verified"
  | "pending"
  | "reactivate"
  | "delete"
  | "mfa"
  | "admin-login"
  | "admin-mfa"
  | "admin-gate"
  | "staff-otp";

type Device = "mobile" | "desktop";

type Meta = { label: string; note: string; app: "app" | "admin" };

const META: Record<AuthVariant, Meta> = {
  login: { label: "Sign in", note: "Password + Google", app: "app" },
  "login-otp": { label: "Email code", note: "Email OTP tab on /login", app: "app" },
  signup: { label: "Create account", note: "Name, handle, email, password", app: "app" },
  forgot: { label: "Forgot password", note: "Email → reset link", app: "app" },
  reset: { label: "New password", note: "Recovery-link callback", app: "app" },
  verify: { label: "Verify email", note: "Confirmation link screen", app: "app" },
  "email-verified": { label: "Email verified", note: "Post-confirmation screen", app: "app" },
  pending: { label: "Deletion pending", note: "30-day grace window", app: "app" },
  reactivate: { label: "Reactivate", note: "Deactivated account", app: "app" },
  delete: { label: "Delete account", note: "Request + confirm", app: "app" },
  mfa: { label: "2FA check", note: "TOTP or email OTP", app: "app" },
  "admin-login": { label: "Staff sign in", note: "Password + Turnstile", app: "admin" },
  "admin-mfa": { label: "Staff 2FA", note: "Authenticator code", app: "admin" },
  "admin-gate": { label: "Gate unlock", note: "ADMIN_ACCESS_KEY", app: "admin" },
  "staff-otp": { label: "Staff email code", note: "Inline OTP fallback", app: "admin" },
};

const ORDER: AuthVariant[] = [
  "login",
  "login-otp",
  "signup",
  "forgot",
  "reset",
  "verify",
  "email-verified",
  "pending",
  "reactivate",
  "delete",
  "mfa",
  "admin-login",
  "staff-otp",
  "admin-mfa",
  "admin-gate",
];

/* Admin surfaces use the admin palette: accent ink is near-black, not white. */
const ADMIN_ON: AuthVariant[] = ["admin-login", "admin-mfa", "admin-gate", "staff-otp"];

/* ------------------------------------------------------------------ *
 * Brand lockup — the real wordmark only (no mark alongside it).
 * getnayi-wordmark.svg carries a 485px square viewBox around wide
 * letterforms, so `height: N` renders the letters at ~N/5. The tight
 * variant has a true letter bounding box (370 x 96.5) and renders at
 * the height you set.
 * ------------------------------------------------------------------ */

function Wordmark({ height = 26 }: { height?: number }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/brand/getnayi-wordmark-tight.svg"
      alt="Getnayi"
      className="tl-wordmark"
      style={{ height }}
    />
  );
}

/* ------------------------------------------------------------------ *
 * Field
 * ------------------------------------------------------------------ */

function Field({
  icon,
  type = "text",
  placeholder,
  autoComplete,
  reveal,
  onToggleReveal,
  hint,
  disabled,
}: {
  icon: React.ReactNode;
  type?: string;
  placeholder: string;
  autoComplete?: string;
  reveal?: boolean;
  onToggleReveal?: () => void;
  hint?: string;
  disabled?: boolean;
}) {
  return (
    <label className="tl-field">
      <span className="tl-field-icon" aria-hidden="true">
        {icon}
      </span>
      <input
        className="tl-input"
        type={type}
        placeholder={placeholder}
        autoComplete={autoComplete}
        readOnly
        disabled={disabled}
        tabIndex={-1}
      />
      {onToggleReveal ? (
        <button
          type="button"
          className="tl-field-trail"
          onClick={onToggleReveal}
          tabIndex={-1}
          aria-label={reveal ? "Hide password" : "Show password"}
        >
          {reveal ? <EyeOffIcon size={17} /> : <EyeIcon size={17} />}
        </button>
      ) : hint ? (
        <span className="tl-field-hint">{hint}</span>
      ) : null}
    </label>
  );
}

function Cta({
  children,
  danger,
}: {
  children: React.ReactNode;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      className={`tl-cta${danger ? " tl-cta--danger" : ""}`}
      tabIndex={-1}
    >
      <span>{children}</span>
      <ArrowRightIcon size={17} />
    </button>
  );
}

function OtpRow({ filled = 0 }: { filled?: number }) {
  return (
    <div className="tl-otp-row">
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <div
          key={i}
          className={`tl-otp-cell${i === filled ? " is-active" : ""}${i < filled ? " is-filled" : ""}`}
        >
          {i < filled ? String((i * 7 + 4) % 10) : ""}
        </div>
      ))}
    </div>
  );
}

function Hint({ children }: { children: React.ReactNode }) {
  return <p className="tl-note">{children}</p>;
}

function Footer({ variant }: { variant: AuthVariant }) {
  const swap =
    variant === "signup"
      ? { pre: "Already have an account? ", cta: "Sign in", to: "Sign in" }
      : variant === "login" || variant === "login-otp"
      ? { pre: "New to Getnayi? ", cta: "Create an account", to: "Create account" }
      : variant === "admin-login" || variant === "staff-otp"
      ? { pre: "Use a staff account ", cta: "on the main site", to: "Sign in" }
      : { pre: "Back to ", cta: "sign in", to: "Sign in" };

  return (
    <div className="tl-foot">
      <p className="tl-foot-swap">
        {swap.pre}
        <span className="tl-link">{swap.cta}</span>
      </p>
      {ADMIN_ON.includes(variant) ? (
        <p className="tl-legal">
          <span className="tl-link">Staff only</span>
          <span className="tl-legal-dot" aria-hidden="true">
            ·
          </span>
          <span className="tl-link">All activity is recorded</span>
        </p>
      ) : (
        <p className="tl-legal">
          <span className="tl-link">Terms</span>
          <span className="tl-legal-dot" aria-hidden="true">
            ·
          </span>
          <span className="tl-link">Privacy</span>
          <span className="tl-legal-dot" aria-hidden="true">
            ·
          </span>
          <span className="tl-link">Community Guidelines</span>
        </p>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Head copy per screen
 * ------------------------------------------------------------------ */

function head(variant: AuthVariant): {
  title: string;
  sub: string;
  back: string | null;
} {
  switch (variant) {
    case "login-otp":
      return {
        title: "Check your email",
        sub: "We sent a 6-digit code to your inbox. It expires in 5 minutes.",
        back: null,
      };
    case "signup":
      return {
        title: "Create your account",
        sub: "Watch, follow, and shop from one feed built for video.",
        back: null,
      };
    case "forgot":
      return {
        title: "Forgot password",
        sub: "Enter the email tied to your account and we'll send a reset link.",
        back: "Back to sign in",
      };
    case "reset":
      return {
        title: "Set a new password",
        sub: "Choose a strong password you haven't used before.",
        back: "Back to sign in",
      };
    case "verify":
      return {
        title: "Check your email",
        sub: "Open the confirmation link to finish setting up your account.",
        back: "Back to sign in",
      };
    case "email-verified":
      return {
        title: "Email verified",
        sub: "Your email is confirmed. You're ready to go.",
        back: null,
      };
    case "pending":
      return {
        title: "Your account is on hold",
        sub: "Nothing is deleted yet. Restore it and everything comes back.",
        back: null,
      };
    case "reactivate":
      return {
        title: "Welcome back",
        sub: "Your profile and videos are hidden. Reactivate to pick up where you left off.",
        back: null,
      };
    case "delete":
      return {
        title: "Delete your account",
        sub: "Deletion is permanent after 30 days.",
        back: "Back to settings",
      };
    case "mfa":
      return {
        title: "Confirm it's you",
        sub: "Enter the 6-digit code from your security app, or the one we emailed you.",
        back: "Use a different account",
      };
    case "admin-login":
      return {
        title: "Staff sign in",
        sub: "Getnayi staff dashboard.",
        back: null,
      };
    case "staff-otp":
      return {
        title: "Check your email",
        sub: "The automated security check couldn't load, so we emailed a 6-digit code. It expires in 5 minutes.",
        back: "Use a different account",
      };
    case "admin-mfa":
      return {
        title: "Enter your code",
        sub: "6-digit code from your security app, or a backup code.",
        back: "Sign in again",
      };
    case "admin-gate":
      return {
        title: "Unlock admin",
        sub: "Paste your access key. It keeps you unlocked for 24 hours on this browser.",
        back: null,
      };
    case "login":
    default:
      return {
        title: "Sign in to Getnayi",
        sub: "Save videos, follow creators, and shop in one place.",
        back: null,
      };
  }
}

/* ------------------------------------------------------------------ *
 * Tabs — the /login Password ⇄ Email-code pair
 * ------------------------------------------------------------------ */

function AuthTabs({ active }: { active: "password" | "code" }) {
  return (
    <div className="tl-tabs" role="tablist" aria-label="Sign-in method">
      <span className={`tl-tab-ind tl-tab-ind--${active}`} aria-hidden="true" />
      <button
        type="button"
        role="tab"
        aria-selected={active === "password"}
        tabIndex={-1}
        className={`tl-tab${active === "password" ? " is-active" : ""}`}
      >
        Password
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={active === "code"}
        tabIndex={-1}
        className={`tl-tab${active === "code" ? " is-active" : ""}`}
      >
        Email code
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Form column — one renderer, fourteen screens
 * ------------------------------------------------------------------ */

function FormColumn({
  variant,
  device,
  onNavigate,
}: {
  variant: AuthVariant;
  device: Device;
  onNavigate?: (v: AuthVariant) => void;
}) {
  const [reveal, setReveal] = useState(false);
  const [confirmReveal, setConfirmReveal] = useState(false);
  const compact = device === "mobile";
  const h = head(variant);

  const body = (() => {
    switch (variant) {
      case "login-otp":
        return (
          <>
            <OtpRow filled={3} />
            <Hint>
              <ClockIcon size={14} /> Didn&apos;t get it? Resend in <strong>42s</strong>
            </Hint>
            <Cta>Verify and continue</Cta>
            <button type="button" className="tl-textbtn" tabIndex={-1}>
              <ArrowLeftIcon size={15} /> Back to password
            </button>
          </>
        );

      case "signup":
        return (
          <>
            <Field icon={<UserIcon size={17} />} placeholder="Your name" autoComplete="name" />
            <Field
              icon={<AtIcon size={17} />}
              placeholder="Username"
              autoComplete="username"
              hint="Unique handle for your profile"
            />
            <Field icon={<MailIcon size={17} />} placeholder="Email address" autoComplete="email" />
            <Field
              icon={reveal ? <EyeOffIcon size={17} /> : <LockIcon size={17} />}
              type={reveal ? "text" : "password"}
              placeholder="Password"
              autoComplete="new-password"
              reveal={reveal}
              onToggleReveal={() => setReveal((v) => !v)}
            />
            <Field
              icon={confirmReveal ? <EyeOffIcon size={17} /> : <LockIcon size={17} />}
              type={confirmReveal ? "text" : "password"}
              placeholder="Confirm password"
              autoComplete="new-password"
              reveal={confirmReveal}
              onToggleReveal={() => setConfirmReveal((v) => !v)}
            />
            <label className="tl-check">
              <span className="tl-check-box is-on" aria-hidden="true">
                <CheckIcon size={13} />
              </span>
              <span className="tl-check-text">
                I agree to the <span className="tl-link">Terms of Service</span> and{" "}
                <span className="tl-link">Privacy Policy</span>
              </span>
            </label>
            <Cta>Create account</Cta>
          </>
        );

      case "forgot":
        return (
          <>
            <Field icon={<MailIcon size={17} />} placeholder="Email address" autoComplete="email" />
            <Cta>Send reset link</Cta>
          </>
        );

      case "reset":
        return (
          <>
            <Field
              icon={reveal ? <EyeOffIcon size={17} /> : <LockIcon size={17} />}
              type={reveal ? "text" : "password"}
              placeholder="New password"
              autoComplete="new-password"
              reveal={reveal}
              onToggleReveal={() => setReveal((v) => !v)}
            />
            <div className="tl-strength">
              <div className="tl-strength-bar">
                <span style={{ width: "62%" }} />
              </div>
              <p className="tl-strength-label">
                <strong>Good</strong>. Add letters, numbers, and symbols.
              </p>
            </div>
            <Field
              icon={confirmReveal ? <EyeOffIcon size={17} /> : <LockIcon size={17} />}
              type={confirmReveal ? "text" : "password"}
              placeholder="Confirm new password"
              autoComplete="new-password"
              reveal={confirmReveal}
              onToggleReveal={() => setConfirmReveal((v) => !v)}
            />
            <Cta>Update password</Cta>
          </>
        );

      case "verify":
        return (
          <>
            <div className="tl-state-icon" aria-hidden="true">
              <MailIcon size={26} />
            </div>
            <p className="tl-state-body">
              If this address is new to Getnayi, we sent a confirmation link. Open it to finish
              setting up your account.
            </p>
            <div className="tl-tips">
              <p className="tl-tips-head">
                <ShieldIcon size={15} /> Didn&apos;t get the link?
              </p>
              <ul>
                <li>Check your spam or junk folder.</li>
                <li>Make sure you used the email you signed up with.</li>
                <li>Confirmation links expire. Use the most recent one.</li>
              </ul>
            </div>
            <Cta>Resend the link</Cta>
            <button
              type="button"
              className="tl-btn-secondary"
              tabIndex={-1}
              onClick={() => onNavigate?.("email-verified")}
            >
              <CheckIcon size={16} /> I&apos;ve verified my email
            </button>
            <button type="button" className="tl-textbtn" tabIndex={-1}>
              Contact support
            </button>
          </>
        );

      case "email-verified":
        return (
          <>
            <div className="tl-state-icon" aria-hidden="true">
              <CheckIcon size={26} />
            </div>
            <p className="tl-state-body">
              Your email is confirmed. Your account is fully set up and you can start watching now.
            </p>
            <Cta>Go to feed</Cta>
            <button type="button" className="tl-textbtn" tabIndex={-1}>
              Back to sign in
            </button>
          </>
        );

      case "pending":
        return (
          <>
            <div className="tl-state-icon is-warn" aria-hidden="true">
              <CalendarIcon size={26} />
            </div>
            <div className="tl-datepill">
              <span>Permanent deletion</span>
              <strong>2 December 2026</strong>
            </div>
            <p className="tl-state-body">
              Until then you can cancel and everything comes back: videos, followers, all of it.
            </p>
            <Cta>Restore account</Cta>
            <button type="button" className="tl-btn-secondary" tabIndex={-1}>
              Sign out for now
            </button>
            <Hint>
              <InfoIcon size={14} /> Continue deletion by doing nothing. After the date above the
              account is permanently removed.
            </Hint>
          </>
        );

      case "reactivate":
        return (
          <>
            <div className="tl-state-icon" aria-hidden="true">
              <PauseIcon size={26} />
            </div>
            <p className="tl-state-body">
              Your profile and videos are hidden. Nothing has been deleted. Reactivate to pick up
              right where you left off.
            </p>
            <Cta>Reactivate account</Cta>
            <button type="button" className="tl-btn-secondary" tabIndex={-1}>
              Stay deactivated
            </button>
          </>
        );

      case "delete":
        return (
          <>
            <ul className="tl-list">
              <li>
                <span>Profile</span>
                <em>permanently removed</em>
              </li>
              <li>
                <span>Videos</span>
                <em>removed permanently</em>
              </li>
              <li>
                <span>Followers, likes, saves</span>
                <em>removed</em>
              </li>
              <li>
                <span>Creator &amp; brand info</span>
                <em>removed</em>
              </li>
            </ul>
            <p className="tl-state-body">
              Some records, such as security, legal and financial, are retained where the law requires and
              no longer identify you. See our <span className="tl-link">privacy policy</span>.
            </p>
            <button type="button" className="tl-btn-secondary" tabIndex={-1}>
              Keep my account
            </button>
            <Cta danger>Continue to deletion</Cta>
          </>
        );

      case "mfa":
        return (
          <>
            <OtpRow filled={4} />
            <Hint>
              <ShieldIcon size={14} /> Codes change every 30 seconds.
            </Hint>
            <Cta>Verify and continue</Cta>
            <button type="button" className="tl-textbtn" tabIndex={-1}>
              <KeyIcon size={15} /> Use a backup code instead
            </button>
            <button type="button" className="tl-textbtn" tabIndex={-1}>
              <ArrowLeftIcon size={15} /> Use a different account
            </button>
          </>
        );

      case "staff-otp":
        return (
          <>
            <OtpRow filled={0} />
            <Cta>Verify and continue</Cta>
            <button type="button" className="tl-textbtn" tabIndex={-1}>
              Use a different account
            </button>
          </>
        );

      case "admin-mfa":
        return (
          <>
            <Field
              icon={<KeyIcon size={17} />}
              placeholder="Security code"
              autoComplete="one-time-code"
              hint="6-digit code, or a backup code"
            />
            <Cta>Verify and continue</Cta>
            <Hint>
              <WarningIcon size={14} /> Lost your device? Contact support.
            </Hint>
          </>
        );

      case "admin-gate":
        return (
          <>
            <Field
              icon={<UnlockIcon size={17} />}
              type="password"
              placeholder="Paste access key"
              autoComplete="off"
            />
            <Cta>Unlock</Cta>
            <Hint>
              <InfoIcon size={14} /> Unlock lasts 24 hours on this browser. The key never appears in
              the address bar.
            </Hint>
          </>
        );

      case "login":
      default:
        return (
          <>
            <Field icon={<MailIcon size={17} />} placeholder="Email address" autoComplete="email" />
            <Field
              icon={reveal ? <EyeOffIcon size={17} /> : <LockIcon size={17} />}
              type={reveal ? "text" : "password"}
              placeholder="Password"
              autoComplete="current-password"
              reveal={reveal}
              onToggleReveal={() => setReveal((v) => !v)}
            />
            <div className="tl-linkRow">
              <span className="tl-inline-link">Forgot password?</span>
            </div>
            <Cta>Sign in</Cta>
          </>
        );
    }
  })();

  const showsAuth =
    variant === "login" ||
    variant === "login-otp" ||
    variant === "signup" ||
    variant === "admin-login" ||
    variant === "staff-otp";

  return (
    <div className="tl-form-col">
      <div className="tl-form-head">
        {!compact ? (
          <div className="tl-brand-row">
            <Wordmark height={26} />
          </div>
        ) : (
          <div className="tl-brand-row tl-brand-row--compact">
            <Wordmark height={22} />
          </div>
        )}

        {h.back ? (
          <button type="button" className="tl-back" tabIndex={-1}>
            <ArrowLeftIcon size={15} />
            <span>{h.back}</span>
          </button>
        ) : null}

        <h1 className="tl-title">{h.title}</h1>
        <p className="tl-sub">{h.sub}</p>
      </div>

      {variant === "login" || variant === "login-otp" ? (
        <AuthTabs active={variant === "login" ? "password" : "code"} />
      ) : null}

      <form className="tl-form" onSubmit={(e) => e.preventDefault()}>
        {body}
      </form>

      {variant === "login" || variant === "signup" ? (
        <>
          <p className="tl-or">{variant === "signup" ? "or sign up with" : "or continue with"}</p>
          <button type="button" className="tl-google" tabIndex={-1}>
            <GoogleIcon />
            <span>Continue with Google</span>
          </button>
        </>
      ) : null}

      {variant === "login" || variant === "login-otp" ? (
        <button type="button" className="tl-guest" tabIndex={-1}>
          Continue as guest
        </button>
      ) : null}

      {showsAuth ? <Footer variant={variant} /> : null}
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Card shell
 * ------------------------------------------------------------------ */

function AuthCard({
  variant,
  device,
  onNavigate,
}: {
  variant: AuthVariant;
  device: Device;
  onNavigate?: (v: AuthVariant) => void;
}) {
  return (
    <div
      className={`tl-card tl-card--${device} tl-card--solo${
        ADMIN_ON.includes(variant) ? " tl-card--admin" : ""
      }`}
    >
      <FormColumn variant={variant} device={device} onNavigate={onNavigate} />
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Workbench
 * ------------------------------------------------------------------ */

export function TempLoginPreview({
  initialDevice = "desktop",
  initialVariant = "login",
}: {
  initialDevice?: Device;
  initialVariant?: AuthVariant;
}) {
  const [device, setDevice] = useState<Device>(initialDevice);
  const [variant, setVariant] = useState<AuthVariant>(initialVariant);

  const appScreens = ORDER.filter((v) => META[v].app === "app");
  const adminScreens = ORDER.filter((v) => META[v].app === "admin");

  const renderPills = (list: AuthVariant[]) =>
    list.map((v) => (
      <button
        key={v}
        type="button"
        className={`tl-pill${variant === v ? " is-active" : ""}`}
        onClick={() => setVariant(v)}
        aria-pressed={variant === v}
        title={META[v].note}
      >
        <span>{META[v].label}</span>
      </button>
    ));

  return (
    <div className="tl-workbench">
      <div className="tl-controls" role="toolbar" aria-label="Preview controls">
        <div className="tl-controls-group">
          <button
            type="button"
            className={`tl-pill${device === "desktop" ? " is-active" : ""}`}
            onClick={() => setDevice("desktop")}
            aria-pressed={device === "desktop"}
          >
            <MonitorIcon size={13} />
            <span>Desktop</span>
          </button>
          <button
            type="button"
            className={`tl-pill${device === "mobile" ? " is-active" : ""}`}
            onClick={() => setDevice("mobile")}
            aria-pressed={device === "mobile"}
          >
            <SmartphoneIcon size={13} />
            <span>Mobile</span>
          </button>
        </div>

        <span className="tl-controls-sep" aria-hidden="true" />

        <div className="tl-controls-group">{renderPills(appScreens)}</div>

        <span className="tl-controls-sep" aria-hidden="true" />

        <div className="tl-controls-group tl-controls-group--admin">{renderPills(adminScreens)}</div>
      </div>

      <div className="tl-stage">
        <div className="tl-stage-inner">
          {device === "desktop" ? (
            <AuthCard
              variant={variant}
              device="desktop"
              onNavigate={setVariant}
            />
          ) : (
            <div className="tl-phone">
              <div className="tl-phone-island" aria-hidden="true" />
              <div className="tl-phone-screen">
                <AuthCard
                  variant={variant}
                  device="mobile"
                  onNavigate={setVariant}
                />
              </div>
            </div>
          )}
        </div>
      </div>

      <p className="tl-hint">
        Switch screens and sizes with the toolbar above · {META[variant].note} · preview only ·{" "}
        <Link href="/login" className="tl-hint-link">
          live /login
        </Link>
      </p>
    </div>
  );
}
