import { NextRequest, NextResponse } from "next/server";
import { logAdminAction } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminOrResponse } from "@/lib/session";
import { commentAlert, notifyUsers } from "@/lib/notify";

const COMMENT_ACTIONS = new Set(["delete", "restore"]);

export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireAdminOrResponse(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const body = await request.json().catch(() => ({}));
    const { ids, action } = body;

    if (!Array.isArray(ids) || ids.length === 0) {
      return NextResponse.json({ error: "ids array is required" }, { status: 400 });
    }
    if (!action || !COMMENT_ACTIONS.has(action.toLowerCase())) {
      return NextResponse.json({ error: "Valid action is required (delete or restore)" }, { status: 400 });
    }

    const cleanIds = ids.filter((id: unknown) => typeof id === "string").map((id: string) => id.trim()).filter(Boolean);
    if (cleanIds.length === 0) {
      return NextResponse.json({ error: "No valid ids provided" }, { status: 400 });
    }

    const now = new Date().toISOString();
    const { data: existing } = await admin
      .from("Comment")
      .select("id, text, deletedAt, userId, videoId")
      .in("id", cleanIds);

    if (action.toLowerCase() === "delete") {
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
    return NextResponse.json({ error: "Failed to update comments" }, { status: 500 });
  }
}
