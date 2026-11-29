"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { ipKeyFromHeaders, rateLimit } from "@/lib/rate-limit";
import { logSecurityEvent } from "@/lib/security-log";
import { hashRecoveryCode, findUnusedIndex, type RecoveryCode } from "@/lib/recovery-codes";
import {
  clearPendingMfaSession,
  issueVerifiedMfaSession,
  readPendingMfaSession,
} from "@/lib/mfa-session";
import { isSafeRedirectPath } from "@/lib/redirect";
import { kvSetNX } from "@/lib/kv";
import type { AuthResult } from "@/lib/supabase/actions";

const MFA_REPLAY_TTL_SECONDS = 5 * 60;

function mfaStepKey(userId: string, step: number): string {
  return `mfa-step:${userId}:${step}`;
}

function currentTotpStep(): number {
  return Math.floor(Date.now() / 1000 / 30);
}

async function mfaStepReplayed(userId: string, step: number): Promise<boolean> {
  // Distributed single-use claim: a TOTP stepcode must never verify twice,
  // on any instance. kvSetNX is atomic  -  false means this exact step was
  // already consumed within the window. Falls back to per-instance memory
  // when KV is unconfigured (same posture as the rate-limit store).
  return !(await kvSetNX(mfaStepKey(userId, step), "1", MFA_REPLAY_TTL_SECONDS));
}

const CHALLENGE_SEND = { limit: 6, windowMs: 600_000 } as const;
const CHALLENGE_VERIFY = { limit: 10, windowMs: 600_000 } as const;

async function limited(
  prefix: string,
  bucket: { limit: number; windowMs: number },
  userKey?: string
): Promise<boolean> {
  const hdrs = await headers();
  const ip = ipKeyFromHeaders(hdrs);
  const checks = [rateLimit({ key: `${prefix}:ip:${ip}`, ...bucket })];
  if (userKey) checks.push(rateLimit({ key: `${prefix}:user:${userKey}`, ...bucket }));
  const results = await Promise.all(checks);
  return results.some((r) => !r.ok);
}

function siteOrigin(): string {
  const url = process.env.NEXT_PUBLIC_SITE_URL;
  return (url ?? "http://localhost:3000").replace(/\/$/, "");
}

/**
 * Send (or resend) the email second-factor code.
 *
 * Only reachable while a valid PENDING ticket is held  -  i.e. after the password
 * step actually succeeded. That is the property that stops this endpoint being
 * used to spam codes to arbitrary addresses or to bypass the password.
 */
export async function sendEmailMfaCode(): Promise<AuthResult> {
  const pendingUserId = await readPendingMfaSession();
  if (!pendingUserId) {
    return { error: "Your sign-in expired. Please sign in again.", signedOut: true };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || user.id !== pendingUserId || !user.email) {
    await clearPendingMfaSession();
    return { error: "Your sign-in expired. Please sign in again.", signedOut: true };
  }

  if (await limited("mfa-send", CHALLENGE_SEND, pendingUserId)) {
    void logSecurityEvent("rate_limit_blocked", "main", pendingUserId, { action: "mfa_code_send" });
    return { error: "Too many codes requested. Wait a few minutes and try again.", cooldown: true };
  }

  const { error } = await supabase.auth.signInWithOtp({
    email: user.email,
    options: {
      shouldCreateUser: false,
      // The emailRedirectTo enables the magic-link fallback path: if the user
      // clicks the link in the email, the auth callback verifies the OTP session
      // and mints the MFA verified cookie.
      // BUT: the primary MFA flow expects the user to manually enter the 6-digit
      // code from the email. The SUPABASE "Email OTP" TEMPLATE MUST include
      // {{ .Token }} in the body for the code to be visible. If the template only
      // has {{ .ConfirmationURL }}, the user gets a "Sign in" button with no code.
      // See docs/EMAIL_TEMPLATES.md for required template configuration.
      emailRedirectTo: `${siteOrigin()}/auth/callback?next=/login/mfa`,
    },
  });

  if (error) {
    console.error("[mfa] signInWithOtp failed:", error.message);
    return { error: "We couldn't send the code. Try again." };
  }

  return { success: true };
}

/**
 * Verify the second factor: email code, authenticator code, or a recovery code.
 * On success, exchanges the PENDING ticket for a VERIFIED one.
 */
export async function verifyMfaChallenge(_prev: AuthResult, formData: FormData): Promise<AuthResult> {
  const pendingUserId = await readPendingMfaSession();
  if (!pendingUserId) {
    return { error: "Your sign-in expired. Please sign in again.", signedOut: true };
  }

  const code = String(formData.get("code") ?? "").replace(/\s+/g, "");
  if (code.length < 6) return { error: "Enter the 6-digit code." };

  if (await limited("mfa-verify", CHALLENGE_VERIFY, pendingUserId)) {
    void logSecurityEvent("rate_limit_blocked", "main", pendingUserId, { action: "mfa_verify" });
    return { error: "Too many attempts. Wait a few minutes and try again." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || user.id !== pendingUserId) {
    await clearPendingMfaSession();
    return { error: "Your sign-in expired. Please sign in again.", signedOut: true };
  }

  const { data: mfaData } = await supabase.rpc("get_my_mfa_state");
  const mfa = (mfaData as { totpEnabled: boolean; emailOtpEnabled: boolean }[] | null)?.[0] ?? null;

  let accepted = false;
  let method: "email" | "totp" | "recovery" = "email";

  // 1. Email code  -  Supabase verifies the token it emailed.
  if (!accepted && mfa?.emailOtpEnabled && user.email && /^\d{6}$/.test(code)) {
    const { data, error } = await supabase.auth.verifyOtp({
      email: user.email,
      token: code,
      type: "email",
    });
    if (!error && data.user?.id === pendingUserId) {
      accepted = true;
      method = "email";
    }
  }

  // 2. Authenticator app (TOTP).
  if (!accepted && mfa?.totpEnabled) {
    const { data: profile } = await supabase
      .from("User")
      .select("totpSecret")
      .eq("id", pendingUserId)
      .maybeSingle();
    if (profile?.totpSecret) {
      const { verifyTotp, totpMatches } = await import("@/lib/totp");
      // Single-use step claim: mirror the admin panel guard (actions.ts:289-294).
      // The claim is consumed BEFORE verifyTotp, so a replayed code within its
      // 30s window either fails the claim (MFA_REPLAY) or  -  if it was already
      // consumed  -  fails verifyTotp on the next step. Claim-then-verify ordering
      // burns the step even on clock-edge failures (fail-closed).
      const step = (() => {
        const cleaned = code.replace(/\s+/g, "");
        if (!/^\d{6}$/.test(cleaned)) return null;
        for (let i = 1; i >= -1; i--) {
          if (totpMatches(profile.totpSecret, (currentTotpStep() + i) * 30, cleaned)) {
            return currentTotpStep() + i;
          }
        }
        return null;
      })();
      if (step === null) {
        // Could not map code to a deterministic step  -  verify statelessly
        // as before, but still record nothing claimable.
        if (/^\d{6}$/.test(code) && verifyTotp(profile.totpSecret, code)) {
          accepted = true;
          method = "totp";
        }
      } else if (await mfaStepReplayed(pendingUserId, step)) {
        void logSecurityEvent("mfa_verify_failed", "main", pendingUserId, {
          at: new Date().toISOString(),
          kind: "replay",
        });
        return { error: "That code isn't valid. Try again." };
      } else if (verifyTotp(profile.totpSecret, code)) {
        accepted = true;
        method = "totp";
      }
    }
  }

  // 3. Recovery code  -  single use, consumed with a compare-and-swap: the UPDATE
  // only lands if totpRecoveryCodes still equals the exact value we validated.
  // A concurrent request that consumed the code first makes this match zero
  // rows, so the code can never be accepted twice (SEC-07).
  if (!accepted) {
    const { data: profile } = await supabase
      .from("User")
      .select("totpRecoveryCodes")
      .eq("id", pendingUserId)
      .maybeSingle();
    const stored = Array.isArray(profile?.totpRecoveryCodes)
      ? (profile.totpRecoveryCodes as RecoveryCode[])
      : [];
    if (stored.length > 0) {
      const idx = findUnusedIndex(stored, hashRecoveryCode(code));
      if (idx >= 0) {
        const next = stored.map((c, i) => (i === idx ? { ...c, usedAt: new Date().toISOString() } : c));
        const { data: consumed, error: consumeErr } = await createAdminClient()
          .from("User")
          .update({ totpRecoveryCodes: next })
          .eq("id", pendingUserId)
          .eq("totpRecoveryCodes", JSON.stringify(stored))
          .select("id");
        if (!consumeErr && (consumed ?? []).length > 0) {
          accepted = true;
          method = "recovery";
        }
      }
    }
  }

  if (!accepted) {
    void logSecurityEvent("mfa_verify_failed", "main", pendingUserId, {
      at: new Date().toISOString(),
      kind: /^\d{6}$/.test(code) ? "otp" : "recovery",
    });
    return { error: "That code isn't valid. Try again." };
  }

  await clearPendingMfaSession();
  await issueVerifiedMfaSession(pendingUserId);

  void logSecurityEvent("new_device_login", "main", pendingUserId, {
    at: new Date().toISOString(),
    method,
    second_factor: true,
  });

  revalidatePath("/", "layout");

  const raw = String(formData.get("redirect") ?? "");
  const safe = isSafeRedirectPath(raw) ? raw : "/feed";
  return { success: true, redirectTo: safe };
}

/** Abandon the challenge (wrong account). Clears pending + signs out. */
export async function abandonMfaChallenge(): Promise<void> {
  const supabase = await createClient();
  await clearPendingMfaSession();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
}