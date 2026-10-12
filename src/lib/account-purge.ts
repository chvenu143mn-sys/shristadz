import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { deleteStreamVideo } from "@/lib/bunny";

export type PurgeResult = {
  ok: boolean;
  userId?: string;
  error?: string;
  mediaCleanupPending?: boolean;
};

// ── Bunny media cleanup queue helpers ────────────────────────────────────
// Deletions are enqueued with bounded retries (max 5, exponential backoff).
// purgeAccount consults the queue: if any rows for the user are still
// pending/failed, the account is marked DELETED with cleanupPending=true
// — never a false "fully deleted".

async function enqueueMediaCleanup(
  admin: ReturnType<typeof createAdminClient>,
  userId: string,
  kind: "stream_video" | "storage_file",
  refs: string[]
): Promise<void> {
  if (refs.length === 0) return;
  const rows = refs.map((ref) => ({ kind, ref, user_id: userId }));
  const { error } = await admin
    .from("media_cleanup_queue")
    .upsert(rows, { onConflict: "kind,ref", ignoreDuplicates: true });
  if (error) console.error("[media-cleanup] enqueue failed:", error.message);
}

export async function processMediaCleanupBatch(limit = 20): Promise<{ processed: number; done: number; failed: number }> {
  const admin = createAdminClient();
  const { data: due, error } = await admin
    .from("media_cleanup_queue")
    .select("id, kind, ref, user_id, attempts, max_attempts")
    .eq("status", "pending")
    .lte("next_attempt_at", new Date().toISOString())
    .order("id", { ascending: true })
    .limit(limit);
  if (error || !due) return { processed: 0, done: 0, failed: 0 };

  let done = 0;
  let failed = 0;
  const doneIds: Array<string | number> = [];
  type FailureGroup = {
    ids: Array<string | number>;
    attempts: number;
    exhausted: boolean;
    lastError: string;
    nextAttemptAt: string;
  };
  const failureGroups = new Map<string, FailureGroup>();
  const abandonedRows: Array<{ id: string | number; userId: string | null; kind: string; ref: string; lastError: string }> = [];

  for (const row of due) {
    try {
      if (row.kind === "stream_video") {
        await deleteStreamVideo(row.ref);
      } else {
        const { deleteStorageFile } = await import("@/lib/bunny");
        await deleteStorageFile(row.ref);
      }
      doneIds.push(row.id);
      done++;
    } catch (err) {
      const attempts = row.attempts + 1;
      const exhausted = attempts >= row.max_attempts;
      // exponential backoff: 1m, 4m, 16m, 64m, then abandoned
      const backoffMs = Math.min(4 ** attempts * 60_000, 24 * 3600_000);
      const lastError = String(err instanceof Error ? err.message : err).slice(0, 300);
      const groupKey = `${attempts}|${exhausted ? "abandoned" : "pending"}|${lastError}`;
      let group = failureGroups.get(groupKey);
      if (!group) {
        group = {
          ids: [],
          attempts,
          exhausted,
          lastError,
          nextAttemptAt: new Date(Date.now() + backoffMs).toISOString(),
        };
        failureGroups.set(groupKey, group);
      }
      group.ids.push(row.id);
      if (exhausted) {
        abandonedRows.push({
          id: row.id,
          userId: row.user_id ?? null,
          kind: row.kind,
          ref: row.ref,
          lastError: lastError.slice(0, 200),
        });
      }
      failed++;
    }
  }

  if (doneIds.length > 0) {
    await admin
      .from("media_cleanup_queue")
      .update({ status: "done", completed_at: new Date().toISOString(), last_error: null })
      .in("id", doneIds);
  }

  for (const group of failureGroups.values()) {
    await admin
      .from("media_cleanup_queue")
      .update({
        attempts: group.attempts,
        status: group.exhausted ? "abandoned" : "pending",
        last_error: group.lastError,
        next_attempt_at: group.nextAttemptAt,
      })
      .in("id", group.ids);
  }

  if (abandonedRows.length > 0) {
    await admin
      .from("AuditLog")
      .insert(
        abandonedRows.map((row) => ({
          userId: row.userId,
          action: "media.cleanup_abandoned",
          entity: "media_cleanup_queue",
          entityId: String(row.id),
          metadata: { kind: row.kind, ref: row.ref, lastError: row.lastError },
        }))
      )
      .then(() => undefined, () => undefined);
  }

  return { processed: due.length, done, failed };
}

async function mediaCleanupPending(
  admin: ReturnType<typeof createAdminClient>,
  userId: string
): Promise<boolean> {
  const { count } = await admin
    .from("media_cleanup_queue")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .in("status", ["pending", "failed", "abandoned"]);
  return (count ?? 0) > 0;
}

// ── Lazy purge trigger ────────────────────────────────────────────────────
// Runs at login and on the settings/account screen so the final deletion
// happens without cron. The scheduled pg_cron worker (see migration) covers
// users who never return. Safe to call repeatedly.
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

// ── Purge: idempotent; text-FK rows (AuditLog, security_events,
// commercial_disclosures, admin_audit_log, Report) are
// intentionally retained for legal/security/financial reasons and survive
// because the User row is anonymized, never hard-deleted. ──────────────────
export async function purgeAccount(userId: string): Promise<PurgeResult> {
  const admin = createAdminClient();

  const { data: user, error: userErr } = await admin
    .from("User")
    .select("id, accountStatus, purgeAt, deletedAt")
    .eq("id", userId)
    .maybeSingle();
  if (userErr) return { ok: false, error: "Lookup failed" };
  if (!user) return { ok: true, userId, mediaCleanupPending: false }; // already gone: idempotent success
  if (user.accountStatus === "DELETED") {
    // resume from wherever a previous partial run stopped (idempotent re-run)
  } else if (user.accountStatus !== "DELETION_PENDING") {
    return { ok: false, error: "Not pending deletion" };
  }

  const now = new Date().toISOString();

  // ── 0. billing: cancel any live Razorpay mandate at cycle end BEFORE the
  // User row is anonymized (planRef is wiped below). Without this, a purged
  // ACTIVE subscriber keeps getting charged with no account to show for it.
  // Best-effort and non-blocking: a failed cancel must not stop the privacy
  // deletion, but it is audit-logged so finance can chase it manually.
  try {
    const { data: billing } = await admin
      .from("User")
      .select("plan, planStatus, planRef")
      .eq("id", userId)
      .maybeSingle();
    const ref = (billing as { planRef?: unknown } | null)?.planRef;
    const st = (billing as { planStatus?: unknown } | null)?.planStatus;
    if (typeof ref === "string" && ref && st === "ACTIVE") {
      const { cancelSubscriptionAtCycleEnd } = await import("@/lib/razorpay");
      const cancelled = await cancelSubscriptionAtCycleEnd(ref).catch(() => false);
      await admin
        .from("AuditLog")
        .insert({
          userId,
          action: cancelled ? "billing.cancel_at_purge" : "billing.cancel_at_purge_failed",
          entity: "User",
          entityId: userId,
          metadata: { planRef: ref },
        })
        .then(() => undefined, () => undefined);
    }
  } catch (billErr) {
    console.error("[purge] billing cancel check failed", billErr);
  }

  // ── 1. videos: soft-delete rows; enqueue Bunny asset deletions ──
  const { data: videos } = await admin
    .from("Video")
    .select("id, videoUrl, thumbnailUrl")
    .eq("creatorId", userId)
    .is("deletedAt", null);
  const streamGuids = (videos ?? [])
    .map((v: { videoUrl: string | null }) => extractBunnyGuid(v.videoUrl))
    .filter((g): g is string => Boolean(g));
  const { error: softDelErr } = await admin
    .from("Video")
    .update({ status: "DELETED", deletedAt: now })
    .eq("creatorId", userId)
    .is("deletedAt", null);
  if (softDelErr) return { ok: false, error: "Video cleanup failed" };
  await enqueueMediaCleanup(admin, userId, "stream_video", streamGuids);

  // storage-file refs this user owns (avatars path convention)
  await enqueueMediaCleanup(admin, userId, "storage_file", [`avatars/${userId}`]).catch(() => undefined);

  // ── 2. social edges (counter triggers keep other users' counts correct) ──
  const [{ error: fErr }, { error: lErr }, { error: sErr }] = await Promise.all([
    admin.from("Follow").delete().or(`followerId.eq.${userId},followingId.eq.${userId}`),
    admin.from("Like").delete().eq("userId", userId),
    admin.from("Save").delete().eq("userId", userId),
  ]);
  if (fErr || lErr || sErr) return { ok: false, error: "Social graph cleanup failed" };

  // ── 3. devices, notifications, personal operational data ──
  const settled = await Promise.allSettled([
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
    admin.from("Comment").update({ deletedAt: now, deletedByUserId: userId }).eq("userId", userId).is("deletedAt", null),
    admin.from("CreatorProfile").delete().eq("userId", userId),
    admin.from("BrandProfile").delete().eq("userId", userId),
  ]);
  const opFailed = settled.some((r) => r.status === "rejected");
  if (opFailed) return { ok: false, error: "Operational data cleanup failed" };

  // ── 4. product links on the user's videos ──
  const videoIds = (videos ?? []).map((v: { id: string }) => v.id);
  if (videoIds.length > 0) {
    await admin.from("ProductLink").delete().in("videoId", videoIds).then(() => undefined, () => undefined);
  }

  // ── 5. anonymize the User row (retained for FK/legal integrity) ──
  const anonSuffix = userId.replace(/-/g, "").slice(0, 12);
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
      mfaEmailEnabled: false,
      lastLoginIp: null,
      lastLoginUa: null,
      videoCount: 0,
      followerCount: 0,
      followingCount: 0,
      likeCount: 0,
    })
    .eq("id", userId);
  if (anonErr) return { ok: false, error: "Anonymization failed" };

  // ── 6. kill ALL auth identities (email + OAuth) and their sessions ──
  let authDeleted = false;
  try {
    const { error: delErr } = await admin.auth.admin.deleteUser(userId);
    authDeleted = !delErr;
  } catch (err) {
    console.error("[account-purge] auth identity delete threw:", err);
    authDeleted = false;
  }

  // ── 7. honest completion state ──
  const cleanupPending = await mediaCleanupPending(admin, userId);
  if (!authDeleted || cleanupPending) {
    await admin
      .from("AuditLog")
      .insert({
        userId,
        action: authDeleted ? "account.purge_media_pending" : "account.purge_partial",
        entity: "User",
        entityId: userId,
        metadata: { authDeleted, cleanupPending, note: "retry via scheduled worker" },
      })
      .then(() => undefined, () => undefined);
  } else {
    await admin
      .from("AuditLog")
      .insert({
        userId,
        action: "account.purged",
        entity: "User",
        entityId: userId,
        metadata: { videos: videos?.length ?? 0, authDeleted, purgedAt: now },
      })
      .then(() => undefined, () => undefined);
  }

  return { ok: true, userId, mediaCleanupPending: cleanupPending && !authDeleted ? true : cleanupPending };
}

function extractBunnyGuid(videoUrl: string | null): string | null {
  if (!videoUrl) return null;
  const m = videoUrl.match(/b-cdn\.net\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\//i);
  return m?.[1] ?? null;
}
