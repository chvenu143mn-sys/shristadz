import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/session";
import { rateLimit, rateLimitedResponse, ipKey } from "@/lib/rate-limit";

const WAIT_MS = 6000;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function POST(request: Request) {
  const rl = await rateLimit({ key: `push_test:${ipKey(request)}`, limit: 5, windowMs: 60_000 });
  if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? 60_000);

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // H6: this route used to accept a third definition of "is an admin" — any
  // admin_role, plus isAdmin/role — while the admin panel accepts only
  // `isAdmin || role === "ADMIN"` (apps/admin/src/proxy.ts:202,
  // apps/admin/src/lib/session.ts:113). Two answers to the same question is
  // how privilege gaps appear. requireAdmin() is the main app's copy of the
  // panel's predicate, so read the authority from there instead of re-deriving.
  try {
    await requireAdmin();
  } catch (err) {
    if (err instanceof Error && err.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (err instanceof Error && err.message === "Forbidden") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    // A failed read is not a verdict — surface it instead of answering
    // "forbidden" for an account that may well be an admin.
    console.error("[push/test] admin check failed:", err);
    return NextResponse.json({ error: "Failed to verify admin" }, { status: 500 });
  }

  const admin = createAdminClient();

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
    // Only a row the Edge outcome callback marked 'sent' is a delivery.
    // 'pending' after the poll window means nothing was confirmed — reporting
    // ok:true there is how a broken push test still prints "Push sent ✓".
    ok: status === "sent",
    notificationId: notification.id,
    subscriptions: subs.length,
    queueStatus: status,
    lastError,
    timedOut: status === "pending",
  });
}
