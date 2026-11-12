import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { logAdminAction } from "@/lib/audit";
import { deleteStreamVideo, isStreamConfigured } from "@/lib/bunny";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";

// Emergency completion of an account purge. Only valid when the user's own
// grace window has ALREADY expired  -  admins cannot bypass the 30-day window,
// cannot purge active/deactivated accounts, and every call is audited.
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdminWithRateLimit(request);
  if ("error" in auth) return auth.error;

  try {
    const { id: paramId } = await params;
    const { userId } = await request.json();
    if (typeof userId !== "string" || !userId) {
      return adminError(request, "userId is required", 400);
    }
    if (paramId !== userId) {
      return adminError(request, "route id must match userId", 400);
    }

    const admin = createAdminClient();
    const { data: user } = await admin
      .from("User")
      .select('id, "accountStatus", "purgeAt", email, username')
      .eq("id", userId)
      .maybeSingle();
    if (!user) return adminError(request, "User not found", 404);

    if (user.accountStatus !== "DELETION_PENDING") {
      return adminError(request, "Only accounts pending deletion can be purged", 400);
    }
    if (!user.purgeAt || new Date(user.purgeAt).getTime() > Date.now()) {
      return adminError(request, "Grace window has not expired yet  -  the user can still cancel", 400);
    }

    // Inline purge (same logic as the main app's lib, kept local to the admin
    // app since it's a separate deployable).
    const { data: videos } = await admin
      .from("Video")
      .select("id, videoUrl")
      .eq("creatorId", userId)
      .is("deletedAt", null);
    const guids = (videos ?? [])
      .map((v: { videoUrl: string | null }) => v.videoUrl?.match(/b-cdn\.net\/([0-9a-f-]{36})\//i)?.[1] ?? null)
      .filter((g): g is string => Boolean(g));

    // SEC-5: actually delete the Bunny Stream objects. Best-effort (like the
    // auth delete below): a Bunny failure is reported, not allowed to abort the
    // DB purge of an already-grace-expired account.
    let bunnyDeleted = 0;
    let bunnyFailed = 0;
    if (guids.length > 0 && isStreamConfigured()) {
      const results = await Promise.allSettled(guids.map((guid) => deleteStreamVideo(guid)));
      bunnyDeleted = results.filter((r) => r.status === "fulfilled").length;
      bunnyFailed = results.length - bunnyDeleted;
    }

    await admin
      .from("Video")
      .update({ status: "DELETED", deletedAt: new Date().toISOString() })
      .eq("creatorId", userId)
      .is("deletedAt", null);

    const now = new Date().toISOString();
    const anonSuffix = userId.replace(/-/g, "").slice(0, 12);
    const [{ error: fErr }, { error: lErr }, { error: sErr }] = await Promise.all([
      admin.from("Follow").delete().or(`followerId.eq.${userId},followingId.eq.${userId}`),
      admin.from("Like").delete().eq("userId", userId),
      admin.from("Save").delete().eq("userId", userId),
    ]);
    if (fErr || lErr || sErr) throw new Error("social cleanup failed");

    const settled = await Promise.allSettled([
      admin.from("push_subscriptions").delete().eq("user_id", userId),
      admin.from("push_delivery_queue").delete().eq("user_id", userId),
      admin.from("notification_events").delete().eq("user_id", userId),
      admin.from("Notification").delete().eq("userId", userId),
      admin.from("watch_progress").delete().eq("viewer_id", userId),
      admin.from("interaction_events").update({ viewer_id: null }).eq("viewer_id", userId),
      admin.from("user_consents").delete().eq("user_id", userId),
      admin.from("user_notification_preferences").delete().eq("user_id", userId),
      admin.from("user_agreement_acceptances").delete().eq("user_id", userId),
      admin.from("saved_product_alerts").delete().eq("user_id", userId),
      admin.from("search_misses").delete().eq("user_id", userId),
      admin.from("VideoUpload").delete().eq("userId", userId),
      admin.from("Comment").update({ deletedAt: now, deletedByUserId: userId }).eq("userId", userId).is("deletedAt", null),
      admin.from("CreatorProfile").delete().eq("userId", userId),
      admin.from("BrandProfile").delete().eq("userId", userId),
    ]);
    const partialFailures = settled.filter((r) => r.status === "rejected").length;

    const { error: anonErr } = await admin
      .from("User")
      .update({
        name: "Deleted User",
        username: `deleted_${anonSuffix}`,
        email: `deleted_${anonSuffix}@getnayi.invalid`,
        image: null,
        bio: null,
        isVerified: false,
        accountStatus: "DELETED",
        purgeAt: null,
        restoreSnapshot: null,
        totpSecret: null,
        totpEnabled: false,
        totpConfirmedAt: null,
        totpRecoveryCodes: [],
        lastLoginIp: null,
        lastLoginUa: null,
        videoCount: 0,
        followerCount: 0,
        followingCount: 0,
        likeCount: 0,
      })
      .eq("id", userId);
    if (anonErr) throw anonErr;

    let authDeleted = false;
    try {
      const { error: delErr } = await admin.auth.admin.deleteUser(userId);
      authDeleted = !delErr;
    } catch {
      authDeleted = false;
    }

    await logAdminAction({
      action: "user.purged",
      resourceType: "User",
      resourceId: userId,
      before: { accountStatus: user.accountStatus, purgeAt: user.purgeAt, email: user.email },
      after: { accountStatus: "DELETED", authDeleted, partialFailures },
      request,
    });

    if (partialFailures > 0) {
      return NextResponse.json(
        {
          ok: false,
          partial: true,
          partialFailures,
          authDeleted,
          videos: videos?.length ?? 0,
          bunnyGuids: guids.length,
          bunnyDeleted,
          bunnyFailed,
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      authDeleted,
      videos: videos?.length ?? 0,
      bunnyGuids: guids.length,
      bunnyDeleted,
      bunnyFailed,
    });
  } catch (error) {
    console.error("Admin purge error:", error);
    return adminError(request, "Purge failed", 500);
  }
}
