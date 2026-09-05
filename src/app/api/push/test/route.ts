import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimit, rateLimitedResponse } from "@/lib/rate-limit";

const WAIT_MS = 6000;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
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
    return NextResponse.json({ error: "No active push subscriptions for this account" }, { status: 400 });
  }

  // Creating the row fires the INSERT trigger → push_delivery_queue + async Edge dispatch.
  // We do NOT call the Edge Function again here (that would double-send).
  const { data: inserted, error: insertError } = await admin
    .from("Notification")
    .insert({
      id: randomUUID(),
      userId: user.id,
      type: "broadcast",
      title: "Getnayi test notification",
      body: "This is a test push notification from Getnayi admin.",
      data: { destination: "/activity" },
    })
    .select("id")
    .single();
  if (insertError || !inserted) {
    return NextResponse.json({ error: "Failed to create test notification" }, { status: 500 });
  }
  const notification = { id: inserted.id };

  const queueStart = Date.now();
  let status = "pending";
  let lastError: string | null = null;
  while (Date.now() - queueStart < WAIT_MS) {
    await sleep(700);
    const { data: row } = await admin
      .from("push_delivery_queue")
      .select("status, last_error")
      .eq("notification_id", notification.id)
      .maybeSingle();
    if (row) {
      status = (row as { status: string }).status ?? "pending";
      lastError = (row as { last_error: string | null }).last_error ?? null;
      if (status !== "pending") break;
    }
  }

  return NextResponse.json({
    ok: status !== "failed",
    notificationId: notification.id,
    subscriptions: subs.length,
    queueStatus: status,
    lastError,
    timedOut: status === "pending",
  });
}
