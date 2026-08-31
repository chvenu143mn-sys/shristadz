import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { deleteStreamVideo } from "@/lib/bunny";

// Lazy purge trigger: if this user's grace window has expired, run the purge
// now. Called at login and from the pending-deletion screen so the final
// deletion happens without any cron infrastructure. Safe to call repeatedly.
export async function purgeIfDue(userId: string): Promise<boolean> {
  const admin = createAdminClient();
  const { data: user } = await admin
    .from("User")
    .select("accountStatus, purgeAt")
    .eq("id", userId)
    .maybeSingle();
  if (!user || user.accountStatus !== "DELETION_PENDING" || !user.purgeAt) return false;
  if (new Date(user.purgeAt).getTime() > Date.now()) return false;
  const res = await purgeAccount(userId);
  return res.ok;
}

export type PurgeResult = {
  ok: boolean;
  userId?: string;
  error?: string;
  detail?: {
    videos: number;
    follows: number;
    likes: number;
    saves: number;
    pushSubs: number;
    authDeleted: boolean;
  };
};

// Purge a user whose grace window has expired. Idempotent: every step is
// safe to re-run. Rows with text FKs (AuditLog, security_events,
// creator_earnings, commercial_disclosures, admin_audit_log, Report) are
// intentionally retained for legal/security/financial reasons and survive
// because the User row is anonymized, never hard-deleted.
export async function purgeAccount(userId: string): Promise<PurgeResult> {
  const admin = createAdminClient();

  const { data: user, error: userErr } = await admin
    .from("User")
    .select("id, accountStatus, purgeAt, deletedAt, videoCount")
    .eq("id", userId)
    .maybeSingle();
  if (userErr) return { ok: false, error: "Lookup failed" };
  if (!user) return { ok: true, userId, detail: empty() }; // already gone: idempotent success

  // ── 1. videos: soft-delete rows, then delete Bunny assets ──
  const { data: videos } = await admin
    .from("Video")
    .select("id, videoUrl")
    .eq("creatorId", userId)
    .is("deletedAt", null);
  const guids = (videos ?? [])
    .map((v: { videoUrl: string | null }) => extractBunnyGuid(v.videoUrl))
    .filter((g): g is string => Boolean(g));
  const { error: softDelErr } = await admin
    .from("Video")
    .update({ status: "DELETED", deletedAt: new Date().toISOString() })
    .eq("creatorId", userId)
    .is("deletedAt", null);
  if (softDelErr) return { ok: false, error: "Video cleanup failed" };
  await Promise.allSettled(guids.map((g) => deleteStreamVideo(g)));

  // ── 2. social edges (counter triggers keep other users' counts correct) ──
  const [{ error: fErr }, { error: lErr }, { error: sErr }] = await Promise.all([
    admin.from("Follow").delete().or(`followerId.eq.${userId},followingId.eq.${userId}`),
    admin.from("Like").delete().eq("userId", userId),
    admin.from("Save").delete().eq("userId", userId),
  ]);
  if (fErr || lErr || sErr) return { ok: false, error: "Social graph cleanup failed" };

  // ── 3. devices, notifications, personal operational data ──
  const p = Promise.allSettled([
    admin.from("push_subscriptions").delete().eq("user_id", userId),
    admin.from("push_delivery_queue").delete().eq("user_id", userId),
    admin.from("notification_events").delete().eq("user_id", userId),
    admin.from("Notification").delete().eq("userId", userId),
    admin.from("watch_progress").delete().eq("user_id", userId),
    admin.from("interaction_events").update({ user_id: null }).eq("user_id", userId),
    admin.from("user_consents").delete().eq("user_id", userId),
    admin.from("user_notification_preferences").delete().eq("user_id", userId),
    admin.from("user_agreement_acceptances").delete().eq("user_id", userId),
    admin.from("saved_product_alerts").delete().eq("user_id", userId),
    admin.from("search_misses").delete().eq("user_id", userId),
    admin.from("VideoUpload").delete().eq("userId", userId),
    admin.from("Comment").update({ deletedAt: new Date().toISOString(), deletedByUserId: userId }).eq("userId", userId).is("deletedAt", null),
  ]);
  const results = await p;
  const failed = results.find((r) => r.status === "rejected") as PromiseRejectedResult | undefined;
  if (failed) return { ok: false, error: "Operational data cleanup failed" };

  // ── 4. profile-level: CreatorProfile / BrandProfile / product links ──
  const [{ error: cpErr }, { error: bpErr }] = await Promise.all([
    admin.from("CreatorProfile").delete().eq("userId", userId),
    admin.from("BrandProfile").delete().eq("userId", userId),
  ]);
  if (cpErr || bpErr) return { ok: false, error: "Profile cleanup failed" };
  // ProductLinks live on the user's (now soft-deleted) videos — remove them
  const videoIds = (videos ?? []).map((v: { id: string }) => v.id);
  if (videoIds.length > 0) {
    await admin.from("ProductLink").delete().in("videoId", videoIds).then(() => undefined, () => undefined);
  }

  // ── 5. anonymize the User row (retained for FK/legal integrity) ──
  const anonSuffix = userId.replace(/-/g, "").slice(0, 12);
  const now = new Date().toISOString();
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
      deletedAt: user.deletedAt ?? now,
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
  if (anonErr) return { ok: false, error: "Anonymization failed" };

  // ── 6. kill the auth identity (frees the email for future signup) ──
  let authDeleted = false;
  try {
    const { error: delErr } = await admin.auth.admin.deleteUser(userId);
    authDeleted = !delErr;
  } catch {
    authDeleted = false;
  }
  if (!authDeleted) {
    // Non-fatal: the row is already anonymized + content gone. A retry pass
    // or admin re-run will finish identity removal. Record the partial state.
    await admin
      .from("AuditLog")
      .insert({
        userId,
        action: "account.purge_partial",
        entity: "User",
        entityId: userId,
        metadata: { note: "auth identity not removed; retry recommended" },
      })
      .then(() => undefined, () => undefined);
  }

  await admin
    .from("AuditLog")
    .insert({
      userId,
      action: "account.purged",
      entity: "User",
      entityId: userId,
      metadata: {
        videos: videos?.length ?? 0,
        authDeleted,
        purgedAt: now,
      },
    })
    .then(() => undefined, () => undefined);

  return {
    ok: true,
    userId,
    detail: {
      videos: videos?.length ?? 0,
      follows: 0,
      likes: 0,
      saves: 0,
      pushSubs: 0,
      authDeleted,
    },
  };
}

function extractBunnyGuid(videoUrl: string | null): string | null {
  if (!videoUrl) return null;
  const m = videoUrl.match(/b-cdn\.net\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\//i);
  return m?.[1] ?? null;
}

function empty() {
  return { videos: 0, follows: 0, likes: 0, saves: 0, pushSubs: 0, authDeleted: true };
}
