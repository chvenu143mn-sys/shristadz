import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimit, rateLimitedResponse } from "@/lib/rate-limit";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";

function functionsBaseUrl(): string | null {
  try {
    const { hostname } = new URL(SUPABASE_URL);
    const ref = hostname.split(".")[0];
    if (!ref) return null;
    return `https://${ref}.functions.supabase.co`;
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  const rl = await rateLimit({ key: `push_test:${request.headers.get("x-real-ip") || "anon"}`, limit: 5, windowMs: 60_000 });
  if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? 60_000);

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const admin = createAdminClient();
  const { data: profile } = await admin
    .from('"User"')
    .select("admin_role,isAdmin")
    .eq("id", user.id)
    .single();

  if (!profile?.isAdmin && !profile?.admin_role) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { data: subs, error: subsError } = await admin.rpc("get_user_push_subscriptions", {
    p_user_id: user.id,
  });

  if (subsError || !subs?.length) {
    return NextResponse.json({ error: "No active subscriptions found" }, { status: 404 });
  }

  const { prisma } = await import("@/lib/prisma");

  const notification = await prisma.notification.create({
    data: {
      userId: user.id,
      type: "broadcast",
      title: "Getnayi test notification",
      body: "This is a test push notification from Getnayi admin.",
    },
  });

  const base = functionsBaseUrl();
  if (!base) {
    return NextResponse.json({ error: "Failed to resolve functions URL" }, { status: 500 });
  }

  const fnRes = await fetch(`${base}/send-push`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`,
    },
    body: JSON.stringify({
      notification_id: notification.id,
      user_id: user.id,
      type: "broadcast",
      title: "Getnayi test notification",
      body: "This is a test push notification from Getnayi admin.",
    }),
  });

  const fnData = await fnRes.json().catch(() => ({}));

  if (!fnRes.ok) {
    return NextResponse.json(
      { error: "Push delivery failed", detail: fnData.error ?? "Edge function error" },
      { status: 502 }
    );
  }

  return NextResponse.json({
    ok: true,
    notificationId: notification.id,
    subscriptions: subs.length,
    delivery: fnData,
  });
}
