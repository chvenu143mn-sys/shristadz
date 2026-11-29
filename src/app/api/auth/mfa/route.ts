import { NextRequest, NextResponse } from "next/server";
import { jsonError } from "@/lib/http";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAuth } from "@/lib/session";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { logSecurityEvent } from "@/lib/security-log";
import { generateSecret, otpauthUri } from "@/lib/totp";


const MFA_SETUP = { limit: 5, windowMs: 600_000 } as const;
const MFA_VERIFY = { limit: 10, windowMs: 600_000 } as const;

export async function GET(request: NextRequest) {
  const user = await requireAuth().catch(() => null);
  if (!user) return jsonError("Unauthorized", 401);

  const adminLimit = await rateLimit({ key: `mfa-setup:user:${user.id}`, ...MFA_SETUP });
  if (!adminLimit.ok) return rateLimitedResponse(adminLimit.retryAfterMs ?? 60_000);

  const supabase = await createClient();
  const { data: profile, error: profileErr } = await supabase
    .from("User")
    .select("totpEnabled, totpSecret, mfaEmailEnabled")
    .eq("id", user.id)
    .maybeSingle();

  if (profileErr) console.error("[mfa] status read failed:", profileErr.message);

  return NextResponse.json({
    enabled: profile?.totpEnabled ?? false,
    hasSecret: Boolean(profile?.totpSecret),
    emailOtpEnabled: profile?.mfaEmailEnabled ?? false,
  });
}

export async function POST(request: NextRequest) {
  const user = await requireAuth().catch(() => null);
  if (!user) return jsonError("Unauthorized", 401);

  const [ipLimit, userLimit] = await Promise.all([
    rateLimit({ key: `mfa-setup:ip:${ipKey(request)}`, ...MFA_SETUP }),
    rateLimit({ key: `mfa-setup:user:${user.id}`, ...MFA_SETUP }),
  ]);
  if (!ipLimit.ok) return rateLimitedResponse(ipLimit.retryAfterMs ?? 60_000);
  if (!userLimit.ok) return rateLimitedResponse(userLimit.retryAfterMs ?? 60_000);

  const supabase = await createClient();
  const { data: profile, error: profileErr } = await supabase
    .from("User")
    .select("email, totpEnabled, totpSecret, mfaEmailEnabled")
    .eq("id", user.id)
    .maybeSingle();

  if (profileErr) {
    console.error("[mfa] profile read failed:", profileErr.message);
    return jsonError("Could not read your account. Try again.", 500);
  }

  if (!profile) {
    return jsonError("Account not found", 404);
  }

  // An account that has already completed setup must never get its live secret
  // back: possession of `totpSecret` is a permanent second factor, so handing it
  // to any session holder (hijacked session, shared device, XSS) would void MFA
  // for good. Mirrors the admin panel's beginMfaSetup.
  if (profile.totpEnabled) {
    return NextResponse.json({
      enabled: true,
      emailOtpEnabled: profile.mfaEmailEnabled ?? false,
    });
  }

  // Start setup: generate and store a secret
  const secret = generateSecret();
  const email = profile.email ?? user.email ?? "";
  const { error } = await createAdminClient().from("User").update({ totpSecret: secret }).eq("id", user.id);
  if (error) return jsonError("Could not start MFA setup", 500);

  return NextResponse.json({
    secret,
    otpauthUrl: otpauthUri(secret, email),
    emailOtpEnabled: profile.mfaEmailEnabled ?? false,
  });
}

export async function PATCH(request: NextRequest) {
  const user = await requireAuth().catch(() => null);
  if (!user) return jsonError("Unauthorized", 401);

  const body = await request.json().catch(() => ({}));
  const action = body.action;

  if (action === "verify") {
    // Verify a code during setup or generate recovery codes
    const code = typeof body.code === "string" ? body.code.trim() : "";
    if (!code) return jsonError("Enter a 6-digit code", 400);

    const verifyLimit = await rateLimit({ key: `mfa-verify:user:${user.id}`, ...MFA_VERIFY });
    if (!verifyLimit.ok) return rateLimitedResponse(verifyLimit.retryAfterMs ?? 60_000);

    const supabase = await createClient();
    const { data: profile } = await supabase
      .from("User")
      .select("totpSecret, totpEnabled, totpRecoveryCodes")
      .eq("id", user.id)
      .maybeSingle();

    if (!profile?.totpSecret) return jsonError("Start setup first", 400);

    // Import verifyTotp inline to avoid edge runtime issues
    const { verifyTotp } = await import("@/lib/totp");

    if (!verifyTotp(profile.totpSecret, code)) {
      return jsonError("That code isn't valid. Try again.", 400);
    }

    if (profile.totpEnabled) {
      // Already enabled  -  this is for recovery code generation
      return NextResponse.json({ requiresExistingCode: true });
    }

    // Enable TOTP
    const { error } = await createAdminClient()
      .from("User")
      .update({ totpEnabled: true, totpConfirmedAt: new Date().toISOString() })
      .eq("id", user.id);
    if (error) return jsonError("Could not enable MFA", 500);

    void logSecurityEvent("mfa_enabled", "main", user.id, { at: new Date().toISOString() });

    return NextResponse.json({ success: true, enabled: true });
  }

  if (action === "disable") {
    const code = typeof body.code === "string" ? body.code.trim() : "";

    // Same bucket as `verify` and `recovery-codes`: this branch is the one TOTP
    // check that would otherwise run unthrottled, and the route is exempt from
    // the middleware MFA gate, so the bucket is the only brake on an offline
    // rate brute force of the code that turns MFA off.
    const verifyLimit = await rateLimit({ key: `mfa-verify:user:${user.id}`, ...MFA_VERIFY });
    if (!verifyLimit.ok) return rateLimitedResponse(verifyLimit.retryAfterMs ?? 60_000);

    const supabase = await createClient();

    const { data: profile } = await supabase
      .from("User")
      .select("totpEnabled, totpSecret")
      .eq("id", user.id)
      .maybeSingle();

    if (!profile?.totpEnabled) return jsonError("MFA is not enabled", 400);

    if (!code) return jsonError("Enter a 6-digit code to confirm", 400);

    // Fail closed: a row that claims totpEnabled with no secret has nothing to
    // check a code against, so falling through would clear the flag on a
    // session's say-so alone.
    if (!profile.totpSecret) return jsonError("MFA is not enabled", 400);

    const { verifyTotp } = await import("@/lib/totp");
    if (!verifyTotp(profile.totpSecret, code)) {
      return jsonError("That code isn't valid. Try again.", 400);
    }

    const { error } = await createAdminClient()
      .from("User")
      .update({ totpEnabled: false, totpConfirmedAt: null, totpSecret: null })
      .eq("id", user.id);
    if (error) return jsonError("Could not disable MFA", 500);

    void logSecurityEvent("mfa_disabled", "main", user.id, { at: new Date().toISOString() });

    return NextResponse.json({ success: true, enabled: false });
  }

  if (action === "recovery-codes") {
    const code = typeof body.code === "string" ? body.code.trim() : "";

    const rcLimit = await rateLimit({ key: `mfa-recovery:user:${user.id}`, ...MFA_VERIFY });
    if (!rcLimit.ok) return rateLimitedResponse(rcLimit.retryAfterMs ?? 60_000);

    const supabase = await createClient();
    const { data: profile } = await supabase
      .from("User")
      .select("totpEnabled, totpSecret")
      .eq("id", user.id)
      .maybeSingle();

    if (!profile?.totpEnabled) return jsonError("Enable two-factor authentication first", 400);

    if (!code || !profile.totpSecret) {
      return jsonError("Enter a valid 6-digit code to confirm", 400);
    }

    const { verifyTotp } = await import("@/lib/totp");
    if (!verifyTotp(profile.totpSecret, code)) {
      return jsonError("That code isn't valid. Try again.", 400);
    }

    const { generateRecoveryCodes } = await import("@/lib/recovery-codes");
    const { plaintext, stored } = generateRecoveryCodes();

    const { error: saveErr } = await createAdminClient()
      .from("User")
      .update({ totpRecoveryCodes: stored })
      .eq("id", user.id);
    if (saveErr) return jsonError("Could not save recovery codes", 500);

    return NextResponse.json({ codes: plaintext });
  }

  if (action === "email-enable-start") {
    // Email factor needs only the account address, but we still prove the
    // inbox works before turning it on so nobody is locked out by an
    // undeliverable factor. Sends via Supabase Auth (the only configured
    // mail path in Phase 1).
    const sendLimit = await rateLimit({ key: `mfa-email-send:user:${user.id}`, ...MFA_SETUP });
    if (!sendLimit.ok) return rateLimitedResponse(sendLimit.retryAfterMs ?? 60_000);

    const supabase = await createClient();
    // No emailRedirectTo: we want the OTP code, not a magic link.
    // The MFA challenge page expects a 6-digit code from the email.
    // SUPABASE TEMPLATE: "Email OTP" template must include {{ .Token }} in the body.
    // See docs/EMAIL_TEMPLATES.md.
    const { error } = await supabase.auth.signInWithOtp({
      email: user.email,
      options: { shouldCreateUser: false },
    });
    if (error) {
      console.error("[mfa] email-enable-start failed:", error.message);
      return jsonError("Could not send a code right now", 502);
    }
    return NextResponse.json({ success: true, sent: true });
  }

  if (action === "email-enable") {
    const code = typeof body.code === "string" ? body.code.trim() : "";
    if (!/^\d{6}$/.test(code)) {
      return jsonError("Enter the 6-digit code", 400);
    }

    const verifyLimit = await rateLimit({ key: `mfa-verify:user:${user.id}`, ...MFA_VERIFY });
    if (!verifyLimit.ok) return rateLimitedResponse(verifyLimit.retryAfterMs ?? 60_000);

    const supabase = await createClient();
    const { data: verified, error: verifyErr } = await supabase.auth.verifyOtp({
      email: user.email,
      token: code,
      type: "email",
    });
    if (verifyErr || verified.user?.id !== user.id) {
      return jsonError("That code isn't valid. Try again.", 400);
    }

    const { error } = await createAdminClient()
      .from("User")
      .update({ mfaEmailEnabled: true })
      .eq("id", user.id);
    if (error) {
      return jsonError("Could not enable email codes", 500);
    }

    void logSecurityEvent("mfa_enabled", "main", user.id, {
      at: new Date().toISOString(),
      factor: "email",
    });

    return NextResponse.json({ success: true, emailOtpEnabled: true });
  }

  if (action === "email-disable") {
    const disableLimit = await rateLimit({ key: `mfa-email-send:user:${user.id}`, ...MFA_SETUP });
    if (!disableLimit.ok) return rateLimitedResponse(disableLimit.retryAfterMs ?? 60_000);

    const supabase = await createClient();
    const { error } = await createAdminClient()
      .from("User")
      .update({ mfaEmailEnabled: false })
      .eq("id", user.id);
    if (error) {
      return jsonError("Could not disable email codes", 500);
    }

    void logSecurityEvent("mfa_disabled", "main", user.id, {
      at: new Date().toISOString(),
      factor: "email",
    });

    return NextResponse.json({ success: true, emailOtpEnabled: false });
  }

  return jsonError("Invalid action", 400);
}
