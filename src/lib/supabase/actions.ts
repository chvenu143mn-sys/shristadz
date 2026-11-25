"use server";

import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { logSecurityEvent } from "@/lib/security-log";
import { isSafeRedirectPath } from "@/lib/redirect";
import { verifyTurnstileToken, turnstileBlockedReason } from "@/lib/turnstile";
import { purgeIfDue } from "@/lib/account-purge";
import { recordDeferredSignupAcceptances } from "@/lib/legal-deferred-acceptance";
import { firstUnmetRule, friendlyAuthError, isCommonPassword, COMMON_PASSWORD_ERROR } from "@/lib/password-policy";
import { isBreachedPassword, BREACHED_PASSWORD_ERROR } from "@/lib/password-breach";
import { ADULT_AGE, MIN_SIGNUP_AGE } from "@/lib/legal-constants";
import { USERNAME_PATTERN } from "@/lib/validate";
import {
  clearNotRequiredMfaSession,
  clearPendingMfaSession,
  clearVerifiedMfaSession,
  issuePendingMfaSession,
} from "@/lib/mfa-session";
import {
  LOGIN,
  LOGIN_DAY,
  LOGIN_HOUR,
  OAUTH_START,
  PASSWORD_CHANGE,
  RESET,
  SIGNUP,
  SIGNUP_DAY,
  ipKeyFromHeaders,
  rateLimit,
} from "@/lib/rate-limit";

const RESEND_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type AuthResult = {
  error?: string;
  success?: boolean;
  requiresEmailConfirmation?: boolean;
  signedOut?: boolean;
  /** Password accepted but a second factor is still outstanding. */
  mfaRequired?: boolean;
  /** Password accepted but the email-code fallback is outstanding. */
  otpRequired?: boolean;
  /** Server-decided post-auth destination (only when success). */
  redirectTo?: string;
  /** True when the server applied a resend cooldown (MFA email codes). */
  cooldown?: boolean;
};

function getSiteUrl(): string {
  const url = process.env.NEXT_PUBLIC_SITE_URL;
  if (!url) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("NEXT_PUBLIC_SITE_URL must be set in production");
    }
    return "http://localhost:3000";
  }
  return url;
}

async function isRateLimited(prefix: string, buckets: readonly { limit: number; windowMs: number }[]): Promise<boolean> {
  const hdrs = await headers();
  const ip = ipKeyFromHeaders(hdrs);
  const results = await Promise.all(
    buckets.map((b) => rateLimit({ key: `${prefix}:${ip}`, ...b }))
  );
  return results.some((r) => !r.ok);
}

// Auth redirect URLs must match Supabase's allowlist EXACTLY (host included).
// getSiteUrl() reads a static env var, but users reach the app on several
// hosts (www vs apex, preview URLs). Deriving the origin from the request
// itself means the redirect always matches the host the user is actually on.
async function requestOrigin(): Promise<string> {
  const hdrs = await headers();
  const forwardedHost = hdrs.get("x-forwarded-host");
  const forwardedProto = hdrs.get("x-forwarded-proto") ?? "https";
  if (forwardedHost) return `${forwardedProto}://${forwardedHost}`;
  const url = getSiteUrl();
  return url.replace(/\/$/, "");
}

export async function signInWithPassword(
  _prev: AuthResult,
  formData: FormData
): Promise<AuthResult> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!email || !password) return { error: "Enter your email and password." };

  if (await isRateLimited("login", [LOGIN, LOGIN_HOUR, LOGIN_DAY])) {
    return { error: "Too many sign-in attempts. Try again later." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) return { error: "Invalid email or password." };

  // Human check comes AFTER the password is proven: a valid Turnstile token
  // passes silently; a missing/invalid one falls back to an email code (some
  // networks block the challenge CDN entirely, which must never become a
  // permanent lockout). Bots without inbox access fail at the code step.
  const loginToken = String(formData.get("turnstileToken") ?? "") || null;
  if (!(await verifyTurnstileToken(loginToken))) {
    await supabase.auth.signOut().catch(() => null);
    return issueLoginOtp(email);
  }

  return continueMainSignIn(supabase, data.user?.id, email);
}

async function continueMainSignIn(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string | undefined,
  email: string
): Promise<AuthResult> {
  const lifecyclePromise = supabase.rpc("get_my_account_status");
  const mfaPromise = supabase.rpc("get_my_mfa_state");
  void Promise.resolve(mfaPromise).catch(() => undefined);

  // Lifecycle gate: DELETION_PENDING users go to the restore screen; expired
  // windows are purged right here (lazy purge  -  no cron required).
  let status: string | undefined;
  try {
    const lifecycle = await lifecyclePromise;
    status = (lifecycle.data as { accountStatus?: string } | null)?.accountStatus;
  } catch {
    status = undefined;
  }
  if (status === "DELETION_PENDING" || status === "DELETED") {
    const expired = await purgeIfDue(userId!);
    revalidatePath("/", "layout");
    redirect("/account/pending");
  }
  if (status === "DEACTIVATED") {
    revalidatePath("/", "layout");
    redirect("/account/reactivate");
  }

  void recordLoginDevice(supabase, userId).catch(() => undefined);

  // Email-confirmation signups cannot record acceptances before a session
  // exists. Retry the server-side, idempotent receipt on first sign-in so the
  // evidence is durable even if the original client POST was lost.
  await recordDeferredSignupAcceptances(supabase);

  // Second factor: a password-verified session is NOT yet a signed-in session
  // when the account has a factor enabled. Mint the short-lived PENDING ticket
  // and hand off to the challenge; the flow guard refuses every protected route
  // until the VERIFIED ticket is present. Clearing any stale verified ticket
  // here means a fresh password login always re-challenges.
  //
  // Fail CLOSED when the factor state is unreadable: admitting the user without
  // checking would silently skip a configured second factor. The just-created
  // session is revoked so no half-signed-in state lingers; the user retries
  // from the login form (no redirect loop  -  this is a terminal form error).
  let mfa: { totpEnabled: boolean; emailOtpEnabled: boolean } | null = null;
  let mfaUnknown = false;
  try {
    const { data: mfaData, error: mfaError } = await mfaPromise;
    if (mfaError) mfaUnknown = true;
    else mfa = (mfaData as { totpEnabled: boolean; emailOtpEnabled: boolean }[] | null)?.[0] ?? null;
  } catch {
    mfaUnknown = true;
  }
  if (mfaUnknown) {
    await supabase.auth.signOut().catch(() => null);
    return { error: "We couldn't verify your sign-in. Try again." };
  }

  if (mfa && (mfa.totpEnabled || mfa.emailOtpEnabled) && userId) {
    await clearVerifiedMfaSession();
    // The account DOES have a factor, so any cached "no factor needed" proof is
    // stale the moment we learn this  -  dropping it keeps the Edge gate on the
    // live read instead of admitting the session from a pre-enrolment cache.
    await clearNotRequiredMfaSession();
    await issuePendingMfaSession(userId);
    revalidatePath("/", "layout");
    return { success: true, mfaRequired: true };
  }

  revalidatePath("/", "layout");
  return { success: true };
}

const LOGIN_OTP_TTL_SECONDS = 5 * 60;
const OTP_SEND_LIMIT = [{ limit: 3, windowMs: 10 * 60 * 1000 }] as const;
const OTP_VERIFY_BUCKETS = [{ limit: 10, windowMs: 10 * 60 * 1000 }] as const;

function loginOtpKey(userId: string): string {
  return `login-otp:${userId}`;
}

/**
 * Email-code fallback for the human check. Called only after the password is
 * proven and the Turnstile token is missing/invalid  -  networks that block the
 * challenge CDN must never become a permanent lockout. Requires Redis (OTP
 * store) + mail; otherwise returns a terminal error and today's behavior stands.
 */
async function issueLoginOtp(email: string): Promise<AuthResult> {
  const { createHash, randomInt } = await import("node:crypto");
  const { redis } = await import("@/lib/redis");
  const { sendEmail } = await import("@/lib/email");
  if (!redis.isEnabled()) {
    return { error: "We couldn't verify you're human. Try again." };
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));
  void user;
  const admin = createAdminClient();
  const { data: account } = await admin
    .from("User")
    .select("id, email")
    .eq("email", email)
    .maybeSingle();
  const target = account as { id?: string; email?: string } | null;
  if (!target?.id) return { error: "Invalid email or password." };

  if (await isRateLimited(`login-otp:${target.id}`, OTP_SEND_LIMIT)) {
    return { error: "Too many codes sent. Wait a few minutes and try again." };
  }

  const code = String(randomInt(100000, 1000000));
  await redis.set(loginOtpKey(target.id), createHash("sha256").update(code).digest("hex"), LOGIN_OTP_TTL_SECONDS);

  const sent = await sendEmail({
    to: target.email ?? email,
    subject: "Your Getnayi sign-in code",
    html: `<!doctype html><html><body style="margin:0;padding:0;background:#000000;font-family:ui-sans-serif,system-ui,sans-serif;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#000000;padding:24px 12px;"><tr><td align="center"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#111318;border:1px solid rgba(255,255,255,.08);border-radius:12px;padding:24px;"><tr><td style="color:#FFFFFF;font-size:18px;font-weight:600;padding-bottom:14px;">Your sign-in code</td></tr><tr><td style="color:rgba(255,255,255,.72);font-size:15px;line-height:1.5;padding-bottom:12px;">The human check couldn&apos;t load in your browser, so here&apos;s a one-time code instead. It expires in 5 minutes.</td></tr><tr><td style="color:#FFFFFF;font-size:32px;font-weight:700;letter-spacing:8px;padding-bottom:12px;">${code.replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&#39;" })[c] as string)}</td></tr><tr><td style="color:rgba(255,255,255,.48);font-size:12px;line-height:1.5;">If you didn&apos;t try to sign in, change your password  -  someone knows it.</td></tr></table></td></tr></table></body></html>`,
  });
  if (!sent.ok) {
    return {
      error: sent.skipped
        ? "Email codes aren't set up. Complete the human check instead  -  or contact support."
        : "Couldn't send the code. Try again in a minute.",
    };
  }
  return { otpRequired: true };
}

export async function verifyLoginOtp(_prev: AuthResult, formData: FormData): Promise<AuthResult> {
  const { createHash, timingSafeEqual } = await import("node:crypto");
  const { redis } = await import("@/lib/redis");
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const code = String(formData.get("otp") ?? "").trim().replace(/\s+/g, "");
  if (!email || !password) return { error: "Enter your email and password." };
  if (!/^\d{6}$/.test(code)) return { error: "Enter the 6-digit code from your email." };

  if (await isRateLimited(`login-otp-verify:${email.toLowerCase()}`, OTP_VERIFY_BUCKETS)) {
    return { error: "Too many attempts. Request a new code and try again." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: "Invalid email or password." };

  const expected = await redis.get(loginOtpKey(data.user?.id ?? ""));
  const candidate = createHash("sha256").update(code).digest("hex");
  const match =
    typeof expected === "string" &&
    expected.length === candidate.length &&
    timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(candidate, "hex"));
  if (!match) return { error: "That code isn't valid. Check your email and try again." };
  await redis.del(loginOtpKey(data.user?.id ?? ""));

  return continueMainSignIn(supabase, data.user?.id, email);
}

async function recordLoginDevice(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string | undefined
): Promise<void> {
  if (!userId) return;
  try {
    const hdrs = await headers();
    const ip = ipKeyFromHeaders(hdrs);
    const ua = hdrs.get("user-agent") ?? "";
    const { data, error } = await supabase.rpc("update_my_login_meta", {
      p_ip: (ip === "unknown" ? null : ip) as unknown as string,
      p_ua: ua,
    });
    if (error || !data) return;
    const prevIp = (data as { prevIp?: string | null }).prevIp;
    const firstLogin = (data as { firstLogin?: boolean }).firstLogin === true;
    if (!firstLogin && prevIp && prevIp !== ip) {
      await logSecurityEvent("new_device_login", "main", userId, {
        ip,
        prevIp,
        at: new Date().toISOString(),
      });
      try {
        const admin = createAdminClient();
        await admin.from("Notification").insert({
          id: crypto.randomUUID(),
          userId,
          type: "SECURITY",
          title: "New device sign-in",
          body: "We noticed a sign-in from a new device or location. If this wasn't you, change your password.",
        });
      } catch {
        // notification is best-effort
      }
    }
  } catch {
    // never break the login flow
  }
}

function parseBirthDate(formData: FormData): Date | null {
  const day = Number(formData.get("birthDay"));
  const month = Number(formData.get("birthMonth"));
  const year = Number(formData.get("birthYear"));
  if (!day || !month || !year) return null;
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return null;
  if (year < 1900 || year > new Date().getUTCFullYear()) return null;
  return d;
}

function ageInYears(birthDate: Date): number {
  const now = new Date();
  let age = now.getUTCFullYear() - birthDate.getUTCFullYear();
  const m = now.getUTCMonth() - birthDate.getUTCMonth();
  if (m < 0 || (m === 0 && now.getUTCDate() < birthDate.getUTCDate())) age--;
  return age;
}

export async function signUpWithPassword(
  _prev: AuthResult,
  formData: FormData
): Promise<AuthResult> {
  const name = String(formData.get("name") ?? "").trim();
  const username = String(formData.get("username") ?? "").trim().toLowerCase();
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  // India (DPDP Act, 2023) age gate: under-13 is blocked, 13–17 requires
  // guardian consent. Birth date is stored so analytics can be suppressed
  // for minors (isMinor).
  const birthDate = parseBirthDate(formData);
  if (!birthDate) return { error: "Enter a valid date of birth." };
  const age = ageInYears(birthDate);
  if (age < MIN_SIGNUP_AGE) return { error: "Getnayi is only for people aged 13 and older." };
  if (age < ADULT_AGE && String(formData.get("guardianConsent") ?? "") !== "true") {
    return { error: "If you are under 18, a parent or guardian must consent to your use of Getnayi." };
  }

  if (!name || !username || !email || !password) return { error: "Fill in all fields." };
  if (!USERNAME_PATTERN.test(username)) return { error: "Username must be 3–30 lowercase letters, numbers, or underscores." };
  const unmetSignup = firstUnmetRule(password);
  if (unmetSignup) return { error: unmetSignup };
  if (isCommonPassword(password)) return { error: COMMON_PASSWORD_ERROR };

  const blockedSignup = turnstileBlockedReason(String(formData.get("turnstileToken") ?? "") || null);
  if (blockedSignup === "misconfigured") {
    console.error("[signUp] TURNSTILE_SECRET_KEY set without NEXT_PUBLIC_TURNSTILE_SITE_KEY");
    return { error: "Sign-up protection is misconfigured. Contact support." };
  }
  if (blockedSignup === "missing") {
    return { error: "The human check didn't load. Reload the page and try again." };
  }
  if (!(await verifyTurnstileToken(String(formData.get("turnstileToken") ?? "")))) {
    return { error: "We couldn't verify you're human. Try again." };
  }

  if (await isRateLimited("signup", [SIGNUP, SIGNUP_DAY])) {
    return { error: "Too many accounts created from this network. Try again later." };
  }

  if (await isBreachedPassword(password)) return { error: BREACHED_PASSWORD_ERROR };

  const supabase = await createClient();
  const origin = await requestOrigin();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { name, username, birthDate: birthDate.toISOString().slice(0, 10) },
      emailRedirectTo: `${origin}/auth/callback?type=signup`,
    },
  });

  if (error) {
    console.error("[signUp] error:", error);
    // Password-policy rejections (GoTrue demands all four character classes)
    // get clean copy instead of the raw provider sentence.
    const friendly = friendlyAuthError(error.message);
    if (friendly) return { error: friendly };
    // Supabase returns "User already registered" (or similar variants) when the
    // email is already in use. We treat any uniqueness-related error as a
    // "user might already exist" case and return the same message regardless,
    // to avoid email enumeration and to guide the user to sign in or reset.
    const msg = error.message.toLowerCase();
    if (
      msg.includes("already") ||
      msg.includes("duplicate") ||
      msg.includes("exists") ||
      msg.includes("taken") ||
      msg.includes("registered") ||
      (error as { code?: string }).code === "23505" // PostgreSQL unique violation
    ) {
      return {
        requiresEmailConfirmation: true,
        error: "If this email is new, check your inbox to confirm it  -  otherwise, sign in to your existing account.",
      };
    }
    return { error: "We couldn't create your account. Please try again." };
  }

  if (data.session) {
    // Set the username and mark onboarding complete atomically during signup.
    // Pass auth metadata so the RPC can INSERT the User row if the
    // handle_new_user trigger hasn't run yet.
    const authMeta = { email, name, avatar_url: null };
    const { error: onboardingError } = await supabase.rpc("complete_my_onboarding", {
      p_username: username,
      p_auth_meta: authMeta,
    });
    if (onboardingError) {
      console.error("[signUp] complete_my_onboarding failed:", onboardingError.message);
    }
    // Persist the birth date (auth metadata -> User.birthDate). Best-effort,
    // same as onboarding; the auth callback retries it for confirmed-email users.
    try {
      await supabase.rpc("sync_my_signup_birth_date");
    } catch (syncError) {
      console.error("[signUp] sync_my_signup_birth_date failed:", syncError);
    }
    await recordDeferredSignupAcceptances(supabase);
    revalidatePath("/", "layout");
    return { success: true }; // client will redirect to /feed
  }

  // Supabase requires email confirmation  -  tell the client. GoTrue only
  // confirms the REQUEST was accepted; inbox delivery is asynchronous and is
  // never assumed (sender/provider configuration gates it).
  return { requiresEmailConfirmation: true, error: "We've accepted your signup. If this email is new, check your inbox to confirm — otherwise sign in." };
}

export async function resendVerificationEmail(
  _prev: AuthResult,
  formData: FormData
): Promise<AuthResult> {
  const email = String(formData.get("email") ?? "").trim();
  if (!email) return { error: "Enter your email address." };
  if (!RESEND_EMAIL_RE.test(email)) return { error: "That doesn't look like a valid email address." };

  if (await isRateLimited("signup-resend", [SIGNUP])) {
    return { error: "Too many resend requests. Try again later." };
  }

  const supabase = await createClient();
  try {
    const { error } = await supabase.auth.resend({ type: "signup", email });
    if (error) {
      console.error("[resendVerificationEmail] error:", error.message);
      return { error: friendlyAuthError(error.message) ?? "Unable to send verification email. Please try again." };
    }
  } catch (err) {
    console.error("[resendVerificationEmail] network failure:", err);
    return { error: "Network error while sending the email. Check your connection and try again." };
  }

  // Accepted by GoTrue — delivery is asynchronous; never claim receipt.
  return { success: true };
}

export async function resetPassword(_prev: AuthResult, formData: FormData): Promise<AuthResult> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!email) return { error: "Enter your email address." };

  if (await isRateLimited("reset", [RESET])) {
    return { error: "Too many reset requests. Try again later." };
  }

  const supabase = await createClient();
  // Always return success: never reveal whether the email exists (enumeration)
  await supabase.auth.resetPasswordForEmail(email, {
    // Dedicated path (not a query param): Supabase drops custom query params on
    // the recovery redirect. Origin is derived from the request so the redirect
    // matches the host the user is actually on (www vs apex)  -  a mismatch makes
    // Supabase silently fall back to its Site URL, which used to send users to /feed.
    redirectTo: `${await requestOrigin()}/auth/callback/recovery`,
  }).catch(() => null);

  return {};
}

export async function updatePassword(_prev: AuthResult, formData: FormData): Promise<AuthResult> {
  const password = String(formData.get("password") ?? "");
  const unmet = firstUnmetRule(password);
  if (unmet) return { error: unmet };
  if (isCommonPassword(password)) return { error: COMMON_PASSWORD_ERROR };

  // H9: a password change was previously unthrottled, unlike every other
  // credential path. Cap attempts per IP so the endpoint cannot be hammered.
  if (await isRateLimited("password-change", [PASSWORD_CHANGE])) {
    return { error: "Too many attempts. Try again later." };
  }

  if (await isBreachedPassword(password)) return { error: BREACHED_PASSWORD_ERROR };

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    console.error("[updatePassword] error:", error);
    return { error: friendlyAuthError(error.message) ?? "We couldn't update your password. Please try again." };
  }
  // A password change is a high-severity event: revoke every active session
  // (including this one) so stolen sessions die with the old password. The
  // second-factor tickets are scoped to the dead session and go with it.
  await supabase.auth.signOut({ scope: "global" }).catch(() => null);
  await clearVerifiedMfaSession();
  await clearPendingMfaSession();
  await clearNotRequiredMfaSession();
  return { signedOut: true };
}

export async function completeGoogleProfile(
  _prev: AuthResult,
  formData: FormData
): Promise<AuthResult> {
  const name = String(formData.get("name") ?? "").trim();
  const username = String(formData.get("username") ?? "").trim().toLowerCase();

  if (!name) return { error: "Enter your name." };
  if (!USERNAME_PATTERN.test(username)) {
    return { error: "Username must be 3–30 lowercase letters, numbers, or underscores." };
  }

  // DOB is collected for Google signups so the DPDP under-18 guard (grant_
  // consent + isMinor) applies to every account, not just email/password.
  const birthDate = parseBirthDate(formData);
  if (!birthDate) return { error: "Enter a valid date of birth." };
  const age = ageInYears(birthDate);
  if (age < MIN_SIGNUP_AGE) return { error: "Getnayi is only for people aged 13 and older." };
  if (age < ADULT_AGE && String(formData.get("guardianConsent") ?? "") !== "true") {
    return { error: "If you are under 18, a parent or guardian must consent to your use of Getnayi." };
  }

  const supabase = await createClient();
  // Session check: the Supabase session cookie is local and definitive — if it
  // exists, the user has a session, period. A live getUser() round-trip must
  // NOT gate this: a transient Supabase/network failure returns "no user" and
  // would falsely report an expired session right after a successful Google
  // sign-in (seen in production during an Upstash/Supabase timeout blip).
  const cookieJar = await cookies();
  const cookieNames = cookieJar.getAll().map((c) => c.name);
  const hasSessionCookie = cookieNames.some((n) => /^sb-.*-auth-token(\.\d+)?$/.test(n));
  if (!hasSessionCookie) {
    console.error("[completeGoogleProfile] no session cookie", {
      host: (await headers()).get("host") ?? "",
      cookieNames: cookieNames.slice(0, 10),
    });
    return { error: "Your session expired. Please sign in again." };
  }
  const { data, error } = await supabase.rpc("complete_google_profile", {
    p_name: name,
    p_username: username,
    p_birth_date: birthDate.toISOString().slice(0, 10),
    p_guardian_consent: age < ADULT_AGE,
  });
  if (error) {
    console.error("[completeGoogleProfile] RPC error:", error.message);
    return { error: "We couldn't save your profile. Please try again." };
  }
  const result = data as { ok?: boolean; error?: string } | null;
  if (!result?.ok) {
    console.error("[completeGoogleProfile] RPC rejected", {
      code: result?.error ?? null,
      host: (await headers()).get("host") ?? "",
      hasSessionCookie,
    });
    if (result?.error === "unauthenticated") {
      // Cookie existed but GoTrue rejected the token (expired, no valid
      // refresh) — same user-facing outcome, same retry path.
      return { error: "Your session expired. Please sign in again." };
    }
    if (result?.error === "username_taken") {
      return { error: "That username is already taken." };
    }
    if (result?.error === "username_pattern") {
      return { error: "Username must be 3–30 lowercase letters, numbers, or underscores." };
    }
    if (result?.error === "birth_required") {
      return { error: "Enter a valid date of birth." };
    }
    if (result?.error === "birth_under13") {
      return { error: "Getnayi is only for people aged 13 and older." };
    }
    if (result?.error === "guardian_required") {
      return { error: "If you are under 18, a parent or guardian must consent to your use of Getnayi." };
    }
    return { error: "We couldn't save your profile. Please try again." };
  }

  revalidatePath("/", "layout");
  return { success: true };
}

export async function signInWithGoogle(redirectPath?: string) {
  // H9: throttle OAuth start so the redirect endpoint cannot be used to
  // generate unbounded provider traffic or enumerate state params.
  if (await isRateLimited("oauth-start", [OAUTH_START])) {
    redirect("/login?error=rate");
  }

  const supabase = await createClient();
  const origin = await requestOrigin();
  const safeRedirect = redirectPath && isSafeRedirectPath(redirectPath) ? redirectPath : "/feed";
  const redirectTo = `${origin}/auth/callback?next=${encodeURIComponent(safeRedirect)}`;
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo },
  });

  if (error || !data.url) {
    redirect("/login?error=google");
  }
  redirect(data.url);
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  // Second-factor tickets are per-session: drop them so the next login
  // re-challenges instead of inheriting a verified cookie.
  await clearVerifiedMfaSession();
  await clearPendingMfaSession();
  await clearNotRequiredMfaSession();
  revalidatePath("/", "layout");
  redirect("/login");
}
