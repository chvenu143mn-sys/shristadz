import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { logAdminAction } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";
import { commentAlert, notifyUsers } from "@/lib/notify";
import { parseBulkRequest } from "@/lib/bulk";

const COMMENT_ACTIONS = new Set(["DELETE", "RESTORE"]);

export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const body = await request.json().catch(() => ({}));

    const parsed = parseBulkRequest(
      body,
      "action",
      COMMENT_ACTIONS,
      "Valid action is required (delete or restore)"
    );
    if (!parsed.ok) return parsed.error;
    const { ids: cleanIds, value } = parsed;

    const now = new Date().toISOString();
    const { data: existing } = await admin
      .from("Comment")
      .select("id, text, deletedAt, userId, videoId")
      .in("id", cleanIds);

    if (value === "DELETE") {
      const { error } = await admin
        .from("Comment")
        .update({ deletedAt: now, deletedByUserId: auth.user.id })
        .in("id", cleanIds);
      if (error) throw error;

      const alerts = (existing ?? [])
        .filter((c: { deletedAt: string | null; userId: string | null }) => !c.deletedAt && c.userId)
        .map((c: { userId: string; text: string | null; videoId: string | null }) => {
          const alert = commentAlert("removed", c.text);
          return {
            userId: c.userId,
            type: "MODERATION" as const,
            title: alert.title,
            body: alert.body,
            data: c.videoId ? { action: "comment_removed", videoId: c.videoId } : { action: "comment_removed" },
          };
        });
      await notifyUsers(alerts);

      await logAdminAction({
        action: "comment.bulk_soft_delete",
        resourceType: "Comment",
        resourceId: cleanIds.join(","),
        after: { deletedAt: now, deletedByUserId: auth.user.id, count: cleanIds.length },
        request,
      });

      return NextResponse.json({ ok: true, count: cleanIds.length, action: "deleted" });
    }

    // restore
    const { error } = await admin
      .from("Comment")
      .update({ deletedAt: null, deletedByUserId: null })
      .in("id", cleanIds);
    if (error) throw error;

    const restoreAlerts = (existing ?? [])
      .filter((c: { deletedAt: string | null; userId: string | null }) => c.deletedAt && c.userId)
      .map((c: { userId: string; text: string | null; videoId: string | null }) => {
        const alert = commentAlert("restored", c.text);
        return {
          userId: c.userId,
          type: "MODERATION" as const,
          title: alert.title,
          body: alert.body,
          data: c.videoId ? { action: "comment_restored", videoId: c.videoId } : { action: "comment_restored" },
        };
      });
    await notifyUsers(restoreAlerts);

    await logAdminAction({
      action: "comment.bulk_restore",
      resourceType: "Comment",
      resourceId: cleanIds.join(","),
      after: { deletedAt: null, count: cleanIds.length },
      request,
    });

    return NextResponse.json({ ok: true, count: cleanIds.length, action: "restored" });
  } catch (error) {
    console.error("Admin comment bulk update error:", error);
    return adminError(request, "Failed to update comments", 500);
  }
}
