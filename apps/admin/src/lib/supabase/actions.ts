"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { cookies, headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { clearGateTicket } from "@/lib/session";
import { adminLoginRateLimit, rateLimit } from "@/lib/rate-limit";
import { logSecurityEvent, maskEmail } from "@/lib/security-log";
import { generateSecret, otpauthUri, totpMatches, verifyTotp } from "@/lib/totp";
import { generateRecoveryCodes, findUnusedIndex, hashRecoveryCode } from "@/lib/recovery-codes";
import { verifyTurnstileToken } from "@/lib/turnstile";
import { IDLE_COOKIE, isAdminRole } from "@/lib/gate-security";
import {
  MFA_COOKIE,
  MFA_PENDING_COOKIE,
  clearPendingMfaCookie,
  issueMfaCookie,
  issuePendingMfaCookie,
  readPendingMfaCookie,
} from "@/lib/mfa-session";
import { kvDel, kvGet, kvSet, kvSetNX } from "@/lib/kv";
import { sendEmail, otpEmailHtml } from "@/lib/email";
import { randomInt, createHash, timingSafeEqual } from "node:crypto";

const MFA_VERIFY_LIMIT = { limit: 10, windowMs: 600_000 } as const;
const MFA_REPLAY_TTL_SECONDS = 5 * 60;

function mfaStepKey(userId: string, step: number): string {
  return `mfa-step:${userId}:${step}`;
}

function mfaStepForCode(secret: string, code: string): number | null {
  const cleaned = code.replace(/\s+/g, "");
  if (!/^\d{6}$/.test(cleaned)) return null;
  try {
    const cur = Math.floor(Date.now() / 1000 / 30);
    for (let s = cur + 1; s >= cur - 1; s--) {
      if (totpMatches(secret, s * 30, cleaned)) return s;
    }
  } catch {
    return null;
  }
  return null;
}

async function mfaStepReplayed(userId: string, step: number): Promise<boolean> {
  // Distributed replay guard: a TOTP stepcode must never verify twice, on any
  // instance. kvSetNX is atomic  -  false means this exact step was already
  // consumed within the window. Falls back to per-instance memory when KV is
  // unconfigured (same posture as the rate-limit store).
  return !(await kvSetNX(mfaStepKey(userId, step), "1", MFA_REPLAY_TTL_SECONDS));
}

export type AdminAuthResult = { error?: string; mfaRequired?: boolean; otpRequired?: boolean };

export async function signInAsAdmin(
  _prev: AdminAuthResult,
  formData: FormData
): Promise<AdminAuthResult> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { error: "Enter your email and password." };

  // Opt-in bot protection (mirrors the main app): when TURNSTILE_SECRET_KEY is
  // unset verification passes through, so local/dev logins are unaffected.
  // Guard the half-configured state explicitly: secret without a site key
  // means the widget can never render, so every login would fail with no
  // visible reason. Say so instead of blaming the user.
  if (process.env.TURNSTILE_SECRET_KEY && !process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY) {
    console.error("[admin/login] TURNSTILE_SECRET_KEY set without NEXT_PUBLIC_TURNSTILE_SITE_KEY");
    return { error: "Sign-in protection is misconfigured. Contact an administrator." };
  }

  const blockedForMs = await adminLoginRateLimit(email, await headers());
  if (blockedForMs !== undefined) {
    await logSecurityEvent("rate_limit_blocked", "admin", maskEmail(email), {
      reason: "admin_login",
      retryAfterMs: blockedForMs,
    });
    return { error: "Too many sign-in attempts. Try again later." };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    await logSecurityEvent("admin_login_failed", "admin", maskEmail(email), { reason: "invalid_password" });
    return { error: "Invalid email or password." };
  }

  // Password is proven from here on. The human check comes second: a valid
  // Turnstile token passes silently; a missing/invalid one falls back to an
  // email code (some networks block the challenge CDN entirely, which must
  // never become a permanent lockout). Bots without inbox access fail here.
  const turnstileToken = String(formData.get("turnstileToken") ?? "") || null;
  if (!(await verifyTurnstileToken(turnstileToken))) {
    await supabase.auth.signOut().catch(() => {});
    return issueLoginOtp(email);
  }

  return continueAfterPassword(supabase, email);
}

async function continueAfterPassword(
  supabase: Awaited<ReturnType<typeof createClient>>,
  email: string
): Promise<AdminAuthResult> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.id) {
    await supabase.auth.signOut();
    await logSecurityEvent("admin_login_failed", "admin", maskEmail(email), { reason: "session_error" });
    return { error: "Session error. Please sign in again." };
  }

  const adminClient = createAdminClient();
  const { data: profile, error: profileErr } = await adminClient
    .from("User")
    .select("id, isAdmin, role, totpEnabled")
    .eq("id", user.id)
    .maybeSingle();
  if (profileErr || !profile || !isAdminRole(profile)) {
    await supabase.auth.signOut();
    await logSecurityEvent("admin_login_failed", "admin", maskEmail(email), { reason: "not_admin", id: user.id });
    return { error: "This account does not have admin access." };
  }

  if (profile.totpEnabled) {
    // Step 1 of 2: password verified. Keep the Supabase session, but gate the
    // panel behind a TOTP check before anything else is reachable.
    await issuePendingMfaCookie(user.id);
    await logSecurityEvent("admin_login", "admin", maskEmail(email), { id: user.id, mfa: "pending" });
    redirect("/login/mfa");
  }

  await logSecurityEvent("admin_login", "admin", maskEmail(email), { id: user.id });

  revalidatePath("/", "layout");
  redirect("/dashboard");
}

const LOGIN_OTP_TTL_SECONDS = 5 * 60;
const OTP_SEND_LIMIT = { limit: 3, windowMs: 10 * 60 * 1000 } as const;
const OTP_VERIFY_LIMIT = { limit: 10, windowMs: 10 * 60 * 1000 } as const;

function otpKey(userId: string): string {
  return `login-otp:${userId}`;
}

async function issueLoginOtp(email: string): Promise<AdminAuthResult> {
  const adminClient = createAdminClient();
  const { data: account } = await adminClient
    .from("User")
    .select("id, email, isAdmin, role")
    .eq("email", email)
    .maybeSingle();
  const target = account as { id?: string; email?: string; isAdmin?: boolean; role?: string } | null;
  if (!target?.id || !isAdminRole(target)) {
    return { error: "Invalid email or password." };
  }

  const sendLimit = await rateLimit({ key: `login-otp:send:${target.id}`, ...OTP_SEND_LIMIT });
  if (!sendLimit.ok) {
    return { error: "Too many codes sent. Wait a few minutes and try again." };
  }

  const code = String(randomInt(100000, 1000000));
  const codeHash = createHash("sha256").update(code).digest("hex");
  await kvSet(otpKey(target.id), codeHash, LOGIN_OTP_TTL_SECONDS);

  const sent = await sendEmail({
    to: target.email ?? email,
    subject: "Your Getnayi admin sign-in code",
    html: otpEmailHtml(code),
  });
  if (!sent.ok) {
    await logSecurityEvent("admin_login_failed", "admin", maskEmail(email), {
      reason: "login_otp_unavailable",
      id: target.id,
    });
    return {
      error: sent.skipped
        ? "Email codes aren't set up. Complete the human check instead  -  or contact an administrator."
        : "Couldn't send the code. Try again in a minute.",
    };
  }

  await logSecurityEvent("admin_login", "admin", maskEmail(email), { id: target.id, mfa: "otp_sent" });
  return { otpRequired: true };
}

export async function verifyLoginOtp(
  _prev: AdminAuthResult,
  formData: FormData
): Promise<AdminAuthResult> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const code = String(formData.get("otp") ?? "").trim().replace(/\s+/g, "");
  if (!email || !password) return { error: "Enter your email and password." };
  if (!/^\d{6}$/.test(code)) return { error: "Enter the 6-digit code from your email." };

  const verifyLimit = await rateLimit({ key: `login-otp:verify:${email.toLowerCase()}`, ...OTP_VERIFY_LIMIT });
  if (!verifyLimit.ok) {
    return { error: "Too many attempts. Request a new code and try again." };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    await logSecurityEvent("admin_login_failed", "admin", maskEmail(email), { reason: "invalid_password" });
    return { error: "Invalid email or password." };
  }
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.id) {
    await supabase.auth.signOut();
    return { error: "Session error. Please sign in again." };
  }

  const expected = await kvGet(otpKey(user.id));
  const candidate = createHash("sha256").update(code).digest("hex");
  const match =
    typeof expected === "string" &&
    expected.length === candidate.length &&
    timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(candidate, "hex"));
  if (!match) {
    await logSecurityEvent("admin_login_failed", "admin", maskEmail(email), {
      reason: "invalid_login_otp",
      id: user.id,
    });
    return { error: "That code isn't valid. Check your email and try again." };
  }
  await kvDel(otpKey(user.id));

  return continueAfterPassword(supabase, email);
}

export async function signOutAdmin() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  await clearGateTicket();
  const store = await cookies();
  store.delete(MFA_COOKIE);
  store.delete(MFA_PENDING_COOKIE);
  store.delete(IDLE_COOKIE);
  revalidatePath("/", "layout");
  redirect(process.env.NEXT_PUBLIC_MAIN_SITE_URL ?? "/login");
}

export async function verifyMfa(
  _prev: AdminAuthResult,
  formData: FormData
): Promise<AdminAuthResult> {
  const code = String(formData.get("code") ?? "").trim();
  if (!code) return { error: "Enter your 6-digit code or a recovery code." };

  const pending = await readPendingMfaCookie();
  if (!pending) return { error: "Session expired. Sign in again." };

  const mfaLimit = await rateLimit({ key: `mfa:${pending.userId}`, ...MFA_VERIFY_LIMIT });
  if (!mfaLimit.ok) {
    await logSecurityEvent("admin_login_failed", "admin", pending.userId, {
      reason: "mfa_rate_limited",
      id: pending.userId,
    });
    return { error: "Too many attempts. Try again later." };
  }

  const adminClient = createAdminClient();
  const { data: profile, error: profileErr } = await adminClient
    .from("User")
    .select("id, email, totpEnabled, totpSecret, totpRecoveryCodes")
    .eq("id", pending.userId)
    .maybeSingle();
  if (profileErr || !profile?.totpEnabled || !profile.totpSecret) {
    await clearPendingMfaCookie();
    return { error: "Two-factor authentication is not enabled for this account." };
  }

  const codeHash = hashRecoveryCode(code);
  const stored = Array.isArray(profile.totpRecoveryCodes)
    ? (profile.totpRecoveryCodes as Array<{ h: string; usedAt: string | null }>)
    : [];
  const recoveryIdx = findUnusedIndex(stored, codeHash);

  if (recoveryIdx === -1) {
    const step = mfaStepForCode(profile.totpSecret, code);
    // Claim-then-verify ordering: the replay claim consumes the step even if
    // the subsequent verifyTotp fails (clock edge). A failed attempt therefore
    // burns that 30s code  -  fail-closed, and the user simply waits for the
    // next code. This matches the previous single-instance semantics.
    if (step === null || (await mfaStepReplayed(profile.id, step)) || !verifyTotp(profile.totpSecret, code)) {
      await logSecurityEvent("admin_login_failed", "admin", maskEmail(profile.email ?? ""), {
        reason: "invalid_mfa_code",
        id: profile.id,
      });
      return { error: "That code isn't valid. Try again." };
    }
  }

  if (recoveryIdx !== -1) {
    // Use the atomic database function to consume the recovery code
    // This prevents race conditions where concurrent requests could both
    // consume the same code.
    const codeHash = stored[recoveryIdx].h;
    
    const { data: result, error: consumeErr } = await adminClient
      .rpc('consume_mfa_recovery_code', {
        p_user_id: profile.id,
        p_code_hash: codeHash,
      });
    
    if (consumeErr) {
      await logSecurityEvent("admin_login_failed", "admin", maskEmail(profile.email ?? ""), {
        id: profile.id,
        mfa: "recovery_code_rpc_error",
        error: consumeErr.message,
      });
      return { error: "Could not verify the recovery code. Try again." };
    }
    
    const resultRecord =
      typeof result === "object" && result !== null && !Array.isArray(result)
        ? (result as { success?: unknown; reason?: unknown })
        : null;
    if (!resultRecord?.success) {
      await logSecurityEvent("admin_login_failed", "admin", maskEmail(profile.email ?? ""), {
        id: profile.id,
        mfa: "recovery_code_invalid",
        reason: typeof resultRecord?.reason === "string" ? resultRecord.reason : undefined,
      });
      return { error: "That code was already used or is invalid. Try again." };
    }
    
    await logSecurityEvent("admin_login", "admin", maskEmail(profile.email ?? ""), {
      id: profile.id,
      mfa: "recovery_code",
    });
  }

  await clearPendingMfaCookie();
  await issueMfaCookie(profile.id);
  await logSecurityEvent("admin_login", "admin", maskEmail(profile.email ?? ""), {
    id: profile.id,
    mfa: "verified",
  });

  revalidatePath("/", "layout");
  redirect("/dashboard");
}

export async function beginMfaSetup(): Promise<
  { secret?: string; otpauthUrl?: string; enabled: boolean } | { error: string }
> {
  const adminClient = createAdminClient();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.id) return { error: "Not signed in." };

  const { data: profile } = await adminClient
    .from("User")
    .select("id, email, totpEnabled, totpSecret")
    .eq("id", user.id)
    .maybeSingle();
  if (!profile) return { error: "Account not found." };
  if (profile.totpEnabled && profile.totpSecret) {
    return { enabled: true };
  }

  const secret = generateSecret();
  const { error: saveErr } = await adminClient
    .from("User")
    .update({ totpSecret: secret })
    .eq("id", user.id);
  if (saveErr) return { error: "Could not start MFA setup. Try again." };

  return { secret, otpauthUrl: otpauthUri(secret, profile.email ?? user.email ?? "", "Getnayi Admin"), enabled: false };
}

export async function confirmMfaSetup(
  _prev: { error?: string; success?: boolean } | undefined,
  formData: FormData
): Promise<{ error?: string; success?: boolean }> {
  const code = String(formData.get("code") ?? "").trim();
  if (!code) return { error: "Enter your 6-digit code." };

  const adminClient = createAdminClient();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.id) return { error: "Not signed in." };

  const { data: profile } = await adminClient
    .from("User")
    .select("id, email, totpSecret")
    .eq("id", user.id)
    .maybeSingle();
  if (!profile?.totpSecret) return { error: "Start setup first." };
  if (!verifyTotp(profile.totpSecret, code)) {
    return { error: "That code isn't valid. Try again." };
  }

  const { error: saveErr } = await adminClient
    .from("User")
    .update({ totpEnabled: true, totpConfirmedAt: new Date().toISOString() })
    .eq("id", user.id);
  if (saveErr) return { error: "Could not enable MFA. Try again." };

  await issueMfaCookie(user.id);
  await logSecurityEvent("admin_login", "admin", maskEmail(profile.email ?? user.email ?? ""), {
    id: user.id,
    mfa: "enabled",
  });
  revalidatePath("/", "layout");
  return { success: true };
}

export async function disableMfa(code?: string): Promise<{ error?: string; success?: boolean }> {
  const adminClient = createAdminClient();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.id) return { error: "Not signed in." };

  const { data: profile } = await adminClient
    .from("User")
    .select("id, email, totpEnabled, totpSecret")
    .eq("id", user.id)
    .maybeSingle();
  if (!profile?.totpEnabled) return { error: "MFA is not enabled." };

  const fresh = typeof code === "string" ? code.trim() : "";
  if (!fresh || !profile.totpSecret || !verifyTotp(profile.totpSecret, fresh)) {
    return { error: "Enter a valid 6-digit code to confirm." };
  }

  const { error: saveErr } = await adminClient
    .from("User")
    .update({ totpEnabled: false, totpConfirmedAt: null, totpSecret: null })
    .eq("id", user.id);
  if (saveErr) return { error: "Could not disable MFA. Try again." };

  await logSecurityEvent("admin_login", "admin", maskEmail(profile.email ?? ""), {
    id: user.id,
    mfa: "disabled",
  });
  revalidatePath("/", "layout");
  return { success: true };
}

export async function generateMfaRecoveryCodes(code?: string): Promise<
  { codes: string[] } | { error: string }
> {
  const adminClient = createAdminClient();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.id) return { error: "Not signed in." };

  const { data: profile } = await adminClient
    .from("User")
    .select("id, totpEnabled, totpSecret")
    .eq("id", user.id)
    .maybeSingle();
  if (!profile) return { error: "Account not found." };
  if (!profile.totpEnabled) return { error: "Enable two-factor authentication first." };

  const fresh = typeof code === "string" ? code.trim() : "";
  if (!fresh || !profile.totpSecret || !verifyTotp(profile.totpSecret, fresh)) {
    return { error: "Enter a valid 6-digit code to confirm." };
  }

  const { plaintext, stored } = generateRecoveryCodes();
  const { error: saveErr } = await adminClient
    .from("User")
    .update({ totpRecoveryCodes: stored })
    .eq("id", user.id);
  if (saveErr) return { error: "Could not save recovery codes. Try again." };

  await logSecurityEvent("admin_login", "admin", maskEmail(user.email ?? ""), {
    id: user.id,
    mfa: "recovery_codes_regenerated",
  });
  revalidatePath("/", "layout");
  return { codes: plaintext };
}
