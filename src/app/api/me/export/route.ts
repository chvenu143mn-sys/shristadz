import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { applyHeaders, noStoreHeaders } from "@/lib/http";
import { readReauthTicket } from "@/lib/reauth";

export async function GET(request: Request) {
  const user = await requireAuth().catch(() => null);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  // The whole personal dataset in one GET (SEC-019). /api/me/verify-password
  // already exists for "re-authentication for destructive actions"; a 3/hour
  // limit does not stop a hijacked session, a shared device or an XSS, so the
  // caller must have proved the password for THIS account in the last 15 min.
  if (!(await readReauthTicket(user.id))) {
    return applyHeaders(
      NextResponse.json(
        { error: { code: "REAUTH_REQUIRED", message: "Confirm your password to export your data" } },
        { status: 403 }
      ),
      noStoreHeaders()
    );
  }

  const ip = ipKey(request);
  const rl = await rateLimit({ key: `me-export:${user.id}`, limit: 3, windowMs: 3600_000 });
  if (!rl.ok) {
    return applyHeaders(rateLimitedResponse(rl.retryAfterMs ?? 3600_000), noStoreHeaders());
  }

  const supabase = await createClient();
  const admin = createAdminClient();

  const [profileRes, prefsRes, consentsRes, videosRes, commentsRes, likesRes, savedRes, followsRes, followersRes, watchRes, interactionsRes, productsRes, blocksRes, notifsRes, pushRes] =
    await Promise.all([
      admin.from("User").select("id, name, username, email, image, bio, role, isVerified, createdAt").eq("id", user.id).maybeSingle(),
      admin.from("user_notification_preferences").select("*").eq("user_id", user.id),
      admin.from("user_consents").select("purpose, status, granted_at, withdrawn_at").eq("user_id", user.id),
      admin.from("Video").select("id, title, description, createdAt, status").eq("creatorId", user.id).is("deletedAt", null),
      admin.from("Comment").select("id, text, createdAt, deletedAt, videoId").eq("userId", user.id),
      admin.from("Like").select("id, videoId, createdAt").eq("userId", user.id),
      admin.from("Save").select("id, videoId, createdAt").eq("userId", user.id),
      admin.from("Follow").select("id, followingId, createdAt").eq("followerId", user.id),
      admin.from("Follow").select("id, followerId, createdAt").eq("followingId", user.id),
      admin.from("watch_progress").select("video_id, pct, seconds_watched, updated_at").eq("viewer_id", user.id),
      admin.from("interaction_events").select("id, event_type, video_id, created_at").eq("viewer_id", user.id).order("created_at", { ascending: false }).limit(1000),
      supabase.rpc("get_user_products", { p_user_id: user.id }),
      admin.from("Block").select("blockedId, createdAt").eq("blockerId", user.id),
      admin.from("notification_events").select("id, event_type, notification_id, channel, created_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(500),
      admin.from("push_subscriptions").select("id, endpoint, created_at").eq("user_id", user.id),
    ]);

  const profile = profileRes.data;
  const pushSubs = pushRes.data ?? [];

  const exportPayload = {
    generatedAt: new Date().toISOString(),
    user: {
      id: user.id,
      email: user.email,
      name: profile?.name ?? null,
      username: profile?.username ?? null,
      image: profile?.image ?? null,
      bio: profile?.bio ?? null,
      role: profile?.role ?? null,
      isVerified: profile?.isVerified ?? false,
      createdAt: profile?.createdAt ?? null,
    },
    preferences: prefsRes.data ?? [],
    consents: consentsRes.data ?? [],
    content: {
      videos: videosRes.data ?? [],
      products: productsRes.data ?? [],
      comments: commentsRes.data ?? [],
      likes: likesRes.data ?? [],
      saved: savedRes.data ?? [],
    },
    social: {
      following: followsRes.data ?? [],
      followers: followersRes.data ?? [],
      blocks: blocksRes.data ?? [],
    },
    activity: {
      watchProgress: watchRes.data ?? [],
      interactions: interactionsRes.data ?? [],
      notifications: notifsRes.data ?? [],
    },
    devices: {
      pushSubscriptions: pushSubs.map((p) => ({ id: p.id, endpointHost: safeHost(p.endpoint), createdAt: p.created_at })),
    },
    legalNotice:
      "This export contains personal data you have provided to Getnayi. It is provided under the India DPDP Act 2023 and the EU GDPR. To delete your data, use the Delete account action in Settings.",
  };

  return applyHeaders(
    new NextResponse(JSON.stringify(exportPayload, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": `attachment; filename="getnayi-export-${user.id}.json"`,
      },
    }),
    noStoreHeaders()
  );
}

function safeHost(endpoint: string | null | undefined): string | null {
  if (!endpoint) return null;
  try {
    return new URL(endpoint).host;
  } catch {
    return null;
  }
}
