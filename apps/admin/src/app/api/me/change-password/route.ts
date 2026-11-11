import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { logAdminAction } from "@/lib/audit";
import { requireAdminWithRateLimit } from "@/lib/session";
import { isBreachedPassword, BREACHED_PASSWORD_ERROR } from "@/lib/password-breach";

export async function POST(request: NextRequest) {
  const auth = await requireAdminWithRateLimit(request);
  if ("error" in auth) return auth.error;

  const body = await request.json();
  const currentPassword = typeof body?.currentPassword === "string" ? body.currentPassword : "";
  const newPassword = typeof body?.newPassword === "string" ? body.newPassword : "";

  if (!currentPassword || !newPassword) {
    return NextResponse.json({ error: "Current and new password required." }, { status: 400 });
  }

  if (newPassword.length < 8) {
    return NextResponse.json({ error: "Password must be at least 8 characters." }, { status: 400 });
  }

  if (await isBreachedPassword(newPassword)) {
    return NextResponse.json({ error: BREACHED_PASSWORD_ERROR }, { status: 400 });
  }

  const admin = createAdminClient();

  const { error: reauthError } = await admin.auth.signInWithPassword({
    email: auth.user.email,
    password: currentPassword,
  });
  if (reauthError) {
    return NextResponse.json(
      { error: "Could not verify current password." },
      { status: 401 }
    );
  }

  const { error } = await admin.auth.updateUser({ password: newPassword });
  if (error) {
    console.error("[admin change-password] error:", error);
    const friendly =
      /should contain at least one character of each|weak_password|should be at least|should be at most/i.test(
        error.message
      )
        ? "Use at least 8 characters with an uppercase letter, a lowercase letter, a number, and a symbol."
        : "We couldn't update your password. Please try again.";
    return NextResponse.json({ error: friendly }, { status: 500 });
  }

  await logAdminAction({
    action: "admin.password.changed",
    resourceType: "User",
    resourceId: auth.user.id,
    request,
  });

  return NextResponse.json({ success: true, signedOut: true });
}