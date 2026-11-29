import { NextRequest, NextResponse } from "next/server";
import { jsonError } from "@/lib/http";
import { createClient } from "@/lib/supabase/server";
import { requireAuth } from "@/lib/session";
import { ipKey, rateLimit, rateLimitedResponse, LOGIN, LOGIN_HOUR } from "@/lib/rate-limit";
import { logSecurityEvent } from "@/lib/security-log";
import { firstUnmetRule, friendlyAuthError, isCommonPassword, COMMON_PASSWORD_ERROR } from "@/lib/password-policy";
import { isBreachedPassword, BREACHED_PASSWORD_ERROR } from "@/lib/password-breach";

export async function POST(request: NextRequest) {
  const user = await requireAuth().catch(() => null);
  if (!user) return jsonError("Unauthorized", 401);

  const [rlMinute, rlHour, userRl] = await Promise.all([
    rateLimit({ key: `pwd-change:ip:${ipKey(request)}`, ...LOGIN }),
    rateLimit({ key: `pwd-change:ip-hour:${ipKey(request)}`, ...LOGIN_HOUR }),
    rateLimit({ key: `pwd-change:user:${user.id}`, ...LOGIN }),
  ]);
  if (!rlMinute.ok || !rlHour.ok || !userRl.ok) {
    return rateLimitedResponse(
      Math.max(rlMinute.retryAfterMs ?? 0, rlHour.retryAfterMs ?? 0, userRl.retryAfterMs ?? 0) ||
        LOGIN.windowMs
    );
  }

  const body = await request.json().catch(() => ({}));
  const currentPassword = typeof body.currentPassword === "string" ? body.currentPassword : "";
  const newPassword = typeof body.newPassword === "string" ? body.newPassword : "";

  if (!currentPassword || !newPassword) {
    return jsonError("Enter your current password and a new password.", 400);
  }
  const unmet = firstUnmetRule(newPassword);
  if (unmet) {
    return jsonError(unmet, 400);
  }
  if (isCommonPassword(newPassword)) {
    return jsonError(COMMON_PASSWORD_ERROR, 400);
  }
  if (newPassword === currentPassword) {
    return jsonError("New password must be different from your current password.", 400);
  }

  if (await isBreachedPassword(newPassword)) {
    return jsonError(BREACHED_PASSWORD_ERROR, 400);
  }

  const supabase = await createClient();

  const { error: reauthError } = await supabase.auth.signInWithPassword({
    email: user.email,
    password: currentPassword,
  });
  if (reauthError) {
    void logSecurityEvent("gate_failed", "main", user.id, {
      at: new Date().toISOString(),
      reason: "password_change_current",
    });
    return jsonError("We couldn't verify your current password. If you signed up with Google, sign in with Google instead.", 400);
  }

  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) {
    console.error("[/api/auth/change-password] update error:", error.message);
    const friendly = friendlyAuthError(error.message);
    return jsonError(friendly ?? "We couldn't update your password. Please try again.", friendly ? 400 : 500);
  }

  void logSecurityEvent("password_changed", "main", user.id, {
    at: new Date().toISOString(),
  });

  // High-severity event: kill every session signed in with the old password,
  // including this one  -  mirrors the reset-password flow.
  await supabase.auth.signOut({ scope: "global" }).catch(() => null);

  return NextResponse.json({ success: true, signedOut: true });
}
