"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { clearGateTicket } from "@/lib/session";
import { adminLoginRateLimit } from "@/lib/rate-limit";
import { logSecurityEvent, maskEmail } from "@/lib/security-log";
import { generateSecret, otpauthUri, verifyTotp } from "@/lib/totp";
import { generateRecoveryCodes, findUnusedIndex, hashRecoveryCode } from "@/lib/recovery-codes";
import {
  clearPendingMfaCookie,
  issueMfaCookie,
  issuePendingMfaCookie,
  readPendingMfaCookie,
} from "@/lib/mfa-session";

export type AdminAuthResult = { error?: string; mfaRequired?: boolean };

export async function signInAsAdmin(
  _prev: AdminAuthResult,
  formData: FormData
): Promise<AdminAuthResult> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { error: "Enter your email and password." };

  const blockedForMs = await adminLoginRateLimit(email);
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
  if (profileErr || !profile || (!profile.isAdmin && profile.role !== "ADMIN")) {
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

export async function signOutAdmin() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  // Revoke the secret-link door pass - a signed-out browser must re-unlock
  // via /gate before it can reach /login again (middleware 404s without a
  // valid ticket, so /login is not a valid sign-out landing page).
  await clearGateTicket();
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

  // Recovery code path: single-use, hash-compared, audited. Consuming one
  // marks it used so it can never be replayed.
  const codeHash = hashRecoveryCode(code);
  const stored = Array.isArray(profile.totpRecoveryCodes)
    ? (profile.totpRecoveryCodes as Array<{ h: string; usedAt: string | null }>)
    : [];
  const recoveryIdx = findUnusedIndex(stored, codeHash);

  if (recoveryIdx === -1 && !verifyTotp(profile.totpSecret, code)) {
    await logSecurityEvent("admin_login_failed", "admin", maskEmail(profile.email ?? ""), {
      reason: "invalid_mfa_code",
      id: profile.id,
    });
    return { error: "That code isn't valid. Try again." };
  }

  if (recoveryIdx !== -1) {
    stored[recoveryIdx].usedAt = new Date().toISOString();
    const { error: consumeErr } = await adminClient
      .from("User")
      .update({ totpRecoveryCodes: stored })
      .eq("id", profile.id);
    if (consumeErr) {
      return { error: "Could not consume the recovery code. Try again." };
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
  { secret: string; otpauthUrl: string; enabled: boolean } | { error: string }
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
    // Keep the existing secret so the user isn't locked out mid-swap.
    return {
      secret: profile.totpSecret,
      otpauthUrl: otpauthUri(profile.totpSecret, profile.email ?? user.email ?? ""),
      enabled: true,
    };
  }

  const secret = generateSecret();
  const { error: saveErr } = await adminClient
    .from("User")
    .update({ totpSecret: secret })
    .eq("id", user.id);
  if (saveErr) return { error: "Could not start MFA setup. Try again." };

  return { secret, otpauthUrl: otpauthUri(secret, profile.email ?? user.email ?? ""), enabled: false };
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

export async function disableMfa(): Promise<{ error?: string; success?: boolean }> {
  const adminClient = createAdminClient();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.id) return { error: "Not signed in." };

  const { data: profile } = await adminClient
    .from("User")
    .select("id, email, totpEnabled")
    .eq("id", user.id)
    .maybeSingle();
  if (!profile?.totpEnabled) return { error: "MFA is not enabled." };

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

export async function generateMfaRecoveryCodes(): Promise<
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
    .select("id, totpEnabled")
    .eq("id", user.id)
    .maybeSingle();
  if (!profile) return { error: "Account not found." };
  if (!profile.totpEnabled) return { error: "Enable two-factor authentication first." };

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
