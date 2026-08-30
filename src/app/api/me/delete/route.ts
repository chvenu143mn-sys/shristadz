import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { applyHeaders, noStoreHeaders } from "@/lib/http";

export async function DELETE(request: Request) {
  const user = await requireAuth().catch(() => null);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const ip = ipKey(request);
  const rl = await rateLimit({ key: `me-delete:${user.id}`, limit: 1, windowMs: 86400_000 });
  if (!rl.ok) {
    return applyHeaders(rateLimitedResponse(rl.retryAfterMs ?? 86400_000), noStoreHeaders());
  }

  const admin = createAdminClient();
  const now = new Date().toISOString();
  const anonId = `deleted-${user.id.slice(0, 8)}`;

  const { error: profileErr } = await admin
    .from("User")
    .update({
      name: "Deleted User",
      username: anonId,
      email: `deleted-${user.id}@getnayi.com`,
      image: null,
      bio: null,
      isVerified: false,
      deletedAt: now,
    })
    .eq("id", user.id);
  if (profileErr) {
    console.error("[me/delete] User update failed:", profileErr);
    return NextResponse.json({ error: "Failed to delete account" }, { status: 500 });
  }

  await Promise.all([
    admin.from("Video").update({ deletedAt: now }).eq("creatorId", user.id).is("deletedAt", null),
    admin.from("Comment").update({ deletedAt: now, deletedByUserId: user.id }).eq("userId", user.id).is("deletedAt", null),
    admin.from("push_subscriptions").delete().eq("user_id", user.id),
    admin.from("notification_events").delete().eq("user_id", user.id),
    admin.from("watch_progress").delete().eq("user_id", user.id),
    admin.from("interaction_events").delete().eq("user_id", user.id),
    admin.from("user_consents").delete().eq("user_id", user.id),
    admin.from("user_notification_preferences").delete().eq("user_id", user.id),
    admin.from("user_agreement_acceptances").delete().eq("user_id", user.id),
  ]);

  return applyHeaders(
    NextResponse.json({ ok: true, deletedAt: now }),
    noStoreHeaders()
  );
}