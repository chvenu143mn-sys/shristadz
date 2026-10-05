"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { logSecurityEvent } from "@/lib/security-log";
import { isSafeRedirectPath } from "@/lib/redirect";
import { verifyTurnstileToken, turnstileBlockedReason } from "@/lib/turnstile";
import { purgeIfDue } from "@/lib/account-purge";
import { firstUnmetRule, friendlyAuthError, isCommonPassword, COMMON_PASSWORD_ERROR } from "@/lib/password-policy";
import {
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

export type AuthResult = {
  error?: string;
  success?: boolean;
  requiresEmailConfirmation?: boolean;
  signedOut?: boolean;
  /** Password accepted but a second factor is still outstanding. */
  mfaRequired?: boolean;
  /** Server-decided post-auth destination (only when success). */
  redirectTo?: string;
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

  const blockedLogin = turnstileBlockedReason(String(formData.get("turnstileToken") ?? "") || null);
  if (blockedLogin === "misconfigured") {
    console.error("[signIn] TURNSTILE_SECRET_KEY set without NEXT_PUBLIC_TURNSTILE_SITE_KEY");
    return { error: "Sign-in protection is misconfigured. Contact support." };
  }
  if (blockedLogin === "missing") {
    return { error: "The human check didn't load. Reload the page and try again." };
  }
  if (!(await verifyTurnstileToken(String(formData.get("turnstileToken") ?? "")))) {
    return { error: "We couldn't verify you're human. Try again." };
  }

  if (await isRateLimited("login", [LOGIN, LOGIN_HOUR, LOGIN_DAY])) {
    return { error: "Too many sign-in attempts. Try again later." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) return { error: "Invalid email or password." };

  // Lifecycle gate: DELETION_PENDING users go to the restore screen; expired
  // windows are purged right here (lazy purge — no cron required).
  let status: string | undefined;
  try {
    const lifecycle = await supabase.rpc("get_my_account_status");
    status = (lifecycle.data as { accountStatus?: string } | null)?.accountStatus;
  } catch {
    status = undefined;
  }
  if (status === "DELETION_PENDING" || status === "DELETED") {
    const expired = await purgeIfDue(data.user!.id);
    revalidatePath("/", "layout");
    redirect("/account/pending");
  }
  if (status === "DEACTIVATED") {
    revalidatePath("/", "layout");
    redirect("/account/reactivate");
  }

  await recordLoginDevice(supabase, data.user?.id);

  // Second factor: a password-verified session is NOT yet a signed-in session
  // when the account has a factor enabled. Mint the short-lived PENDING ticket
  // and hand off to the challenge; the flow guard refuses every protected route
  // until the VERIFIED ticket is present. Clearing any stale verified ticket
  // here means a fresh password login always re-challenges.
  //
  // Fail CLOSED when the factor state is unreadable: admitting the user without
  // checking would silently skip a configured second factor. The just-created
  // session is revoked so no half-signed-in state lingers; the user retries
  // from the login form (no redirect loop — this is a terminal form error).
  let mfa: { totpEnabled: boolean; emailOtpEnabled: boolean } | null = null;
  let mfaUnknown = false;
  try {
    const { data: mfaData, error: mfaError } = await supabase.rpc("get_my_mfa_state");
    if (mfaError) mfaUnknown = true;
    else mfa = (mfaData as { totpEnabled: boolean; emailOtpEnabled: boolean }[] | null)?.[0] ?? null;
  } catch {
    mfaUnknown = true;
  }
  if (mfaUnknown) {
    await supabase.auth.signOut().catch(() => null);
    return { error: "We couldn't verify your sign-in. Try again." };
  }

  if (mfa && (mfa.totpEnabled || mfa.emailOtpEnabled) && data.user) {
    await clearVerifiedMfaSession();
    await issuePendingMfaSession(data.user.id);
    revalidatePath("/", "layout");
    return { success: true, mfaRequired: true };
  }

  revalidatePath("/", "layout");
  return { success: true };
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
      p_ip: ip === "unknown" ? null : ip,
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

export async function signUpWithPassword(
  _prev: AuthResult,
  formData: FormData
): Promise<AuthResult> {
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!name || !email || !password) return { error: "Fill in all fields." };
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

  const supabase = await createClient();
  const origin = await requestOrigin();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { name },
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
        error: "If this email is new, check your inbox to confirm it — otherwise, sign in to your existing account.",
      };
    }
    return { error: "We couldn't create your account. Please try again." };
  }

  if (data.session) {
    revalidatePath("/", "layout");
    return { success: true }; // client will redirect to /feed
  }

  // Supabase requires email confirmation — tell the client
  return { requiresEmailConfirmation: true, error: "Check your email to confirm your account, then sign in." };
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
    // matches the host the user is actually on (www vs apex) — a mismatch makes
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
  return { signedOut: true };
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
  revalidatePath("/", "layout");
  redirect("/login");
}
