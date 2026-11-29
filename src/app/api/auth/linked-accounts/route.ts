import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireAuth } from "@/lib/session";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { logSecurityEvent } from "@/lib/security-log";
import { redirect } from "next/navigation";

const LINK_LIMIT = { limit: 5, windowMs: 3_600_000 } as const;

function requestOrigin(): string {
  const url = process.env.NEXT_PUBLIC_SITE_URL;
  if (!url) return "http://localhost:3000";
  return url.replace(/\/$/, "");
}

export async function GET(request: Request) {
  const user = await requireAuth().catch(() => null);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const supabase = await createClient();
  const { data: authData } = await supabase.auth.getUser();
  const identities = authData?.user?.identities ?? [];

  const providers = identities.map((i) => ({
    provider: i.provider,
    identityId: i.identity_id,
    email: i.identity_data?.email ?? null,
  }));

  const hasPassword = identities.some((i) => i.provider === "email");

  return NextResponse.json({
    providers,
    hasPassword,
    currentEmail: user.email,
  });
}

export async function POST(request: NextRequest) {
  const user = await requireAuth().catch(() => null);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const provider = typeof body.provider === "string" ? body.provider.trim().toLowerCase() : "";

  if (!provider || !["google"].includes(provider)) {
    return NextResponse.json({ error: "Unsupported provider" }, { status: 400 });
  }

  const [ipLimit, userLimit] = await Promise.all([
    rateLimit({ key: `linked-account:link:ip:${ipKey(request)}`, ...LINK_LIMIT }),
    rateLimit({ key: `linked-account:link:user:${user.id}`, ...LINK_LIMIT }),
  ]);
  if (!ipLimit.ok) return rateLimitedResponse(ipLimit.retryAfterMs ?? 60_000);
  if (!userLimit.ok) return rateLimitedResponse(userLimit.retryAfterMs ?? 60_000);

  const supabase = await createClient();
  const { data: authData } = await supabase.auth.getUser();
  const existing = authData?.user?.identities ?? [];
  if (existing.some((i) => i.provider === provider)) {
    return NextResponse.json({ error: `${provider} is already linked to this account` }, { status: 400 });
  }

  const origin = await requestOrigin();
  const redirectTo = `${origin}/auth/callback/link?next=${encodeURIComponent("/settings/account")}`;

  const { data, error } = await supabase.auth.linkIdentity({
    provider: provider as any,
    options: { redirectTo },
  });

  if (error) {
    console.error("[auth/linked-accounts] linkIdentity failed:", error.message);
    return NextResponse.json({ error: "Could not link this account. Try again." }, { status: 400 });
  }

  redirect(data.url ?? `${origin}/settings/account`);
}

export async function DELETE(request: NextRequest) {
  const user = await requireAuth().catch(() => null);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const [ipLimit, userLimit] = await Promise.all([
    rateLimit({ key: `linked-account:unlink:ip:${ipKey(request)}`, ...LINK_LIMIT }),
    rateLimit({ key: `linked-account:unlink:user:${user.id}`, ...LINK_LIMIT }),
  ]);
  if (!ipLimit.ok) return rateLimitedResponse(ipLimit.retryAfterMs ?? 60_000);
  if (!userLimit.ok) return rateLimitedResponse(userLimit.retryAfterMs ?? 60_000);

  const body = await request.json().catch(() => ({}));
  const provider = typeof body.provider === "string" ? body.provider.trim().toLowerCase() : "";

  if (!provider) return NextResponse.json({ error: "Provider is required" }, { status: 400 });

  const supabase = await createClient();
  const { data: authData } = await supabase.auth.getUser();
  const identity = authData?.user?.identities?.find((i) => i.provider === provider);

  if (!identity) {
    return NextResponse.json({ error: `${provider} is not linked` }, { status: 400 });
  }

  // Don't allow removing the last identity
  if (authData?.user?.identities && authData.user.identities.length <= 1) {
    return NextResponse.json({
      error: "You need at least one sign-in method. Add another account first.",
    }, { status: 400 });
  }

  const { error } = await supabase.auth.unlinkIdentity(identity);
  if (error) {
    console.error("[auth/linked-accounts] unlinkIdentity failed:", error.message);
    return NextResponse.json({ error: "Could not unlink this account. Try again." }, { status: 500 });
  }

  void logSecurityEvent("identity_unlinked", "main", user.id, {
    at: new Date().toISOString(),
    reason: `identity_unlinked:${provider}`,
  });

  return NextResponse.json({ success: true });
}
