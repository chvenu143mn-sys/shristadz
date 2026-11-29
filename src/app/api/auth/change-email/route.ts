import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireAuth } from "@/lib/session";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { logSecurityEvent } from "@/lib/security-log";

const EMAIL_CHANGE_LIMIT = { limit: 3, windowMs: 3_600_000 } as const;

export async function GET(request: Request) {
  const user = await requireAuth().catch(() => null);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const origin = new URL(request.url).origin;
  const redirectTo = `${origin}/settings/account`;

  const supabase = await createClient();
  const { data: authData } = await supabase.auth.getUser();

  const hasPasswordIdentity =
    (authData?.user?.identities ?? []).some((i) => i.provider === "email") ||
    (authData?.user?.app_metadata?.provider ?? "") === "email";

  return NextResponse.json({
    currentEmail: user.email,
    canChangeEmail: hasPasswordIdentity,
  });
}

export async function POST(request: NextRequest) {
  const user = await requireAuth().catch(() => null);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  // Rate limit by IP + user
  const [ipLimit, userLimit] = await Promise.all([
    rateLimit({ key: `email-change:ip:${ipKey(request)}`, ...EMAIL_CHANGE_LIMIT }),
    rateLimit({ key: `email-change:user:${user.id}`, ...EMAIL_CHANGE_LIMIT }),
  ]);
  if (!ipLimit.ok || !userLimit.ok) {
    return rateLimitedResponse(Math.max(ipLimit.retryAfterMs ?? 0, userLimit.retryAfterMs ?? 0) || 60_000);
  }

  const body = await request.json().catch(() => ({}));
  const newEmail = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";

  if (!newEmail) return NextResponse.json({ error: "Enter a new email address." }, { status: 400 });
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(newEmail)) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }
  if (newEmail.length > 254) {
    return NextResponse.json({ error: "Email address is too long." }, { status: 400 });
  }
  if (newEmail === user.email) {
    return NextResponse.json({ error: "That's your current email address." }, { status: 400 });
  }

  const supabase = await createClient();
  const { data: authData } = await supabase.auth.getUser();
  const hasPasswordIdentity =
    (authData?.user?.identities ?? []).some((i) => i.provider === "email") ||
    (authData?.user?.app_metadata?.provider ?? "") === "email";

  if (!hasPasswordIdentity) {
    return NextResponse.json({
      error: "Sign in with email to change your email, or use Google to sign in.",
    }, { status: 400 });
  }

  const origin = new URL(request.url).origin;
  const redirectTo = `${origin}/settings/account`;

  const { error } = await supabase.auth.updateUser(
    { email: newEmail },
    {
      emailRedirectTo: redirectTo,
    }
  );

  if (error) {
    // GoTrue messages leak internals (rate limits, SMTP failures, project refs);
    // the client only needs a fixed, actionable string.
    console.error("[change-email] updateUser failed:", error.message);
    return NextResponse.json({ error: "Could not update email. Try again." }, { status: 400 });
  }

  void logSecurityEvent("email_changed", "main", user.id, {
    at: new Date().toISOString(),
    reason: "email_change_initiated",
  });

  return NextResponse.json({ success: true, message: "Confirmation sent to the new email." });
}
