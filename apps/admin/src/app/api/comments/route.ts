import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { logAdminAction } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";
import { clampInt, clampLimit, escapeIlike } from "@/lib/validate";
import { commentAlert, notifyUser, notifyUsers } from "@/lib/notify";

const COMMENT_STATUSES = new Set(["all", "active", "deleted"]);

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { searchParams } = new URL(request.url);
    const status = (searchParams.get("status") ?? "all").toLowerCase();
    const q = searchParams.get("q")?.trim() ?? "";
    const page = clampInt(searchParams.get("page"), 1);
    const limit = clampLimit(searchParams.get("limit"), 100, 50);
    const offset = (page - 1) * limit;

    if (!COMMENT_STATUSES.has(status)) {
      return adminError(request, "Invalid status. Allowed: all, active, deleted", 400);
    }

    let query = admin
      .from("Comment")
      .select(
        `
        id, userId, videoId, text, createdAt, deletedAt, deletedByUserId,
        user:User(id, name, username, image, isVerified),
        video:Video(id, title, description, thumbnailUrl)
      `,
        { count: "exact" }
      )
      .order("createdAt", { ascending: false })
      .range(offset, offset + limit - 1);

    if (status === "active") {
      query = query.is("deletedAt", null);
    } else if (status === "deleted") {
      query = query.not("deletedAt", "is", null);
    }

    if (q) {
      query = query.ilike("text", `%${escapeIlike(q)}%`);
    }

    const { data, error, count } = await query;
    if (error) throw error;

    const comments = (data ?? []).map((c: any) => {
      const user = Array.isArray(c.user) ? c.user[0] : c.user;
      const video = Array.isArray(c.video) ? c.video[0] : c.video;
      return {
        id: c.id,
        text: c.text,
        createdAt: c.createdAt,
        deletedAt: c.deletedAt,
        deletedByUserId: c.deletedByUserId,
        status: c.deletedAt ? "deleted" : "active",
        date: c.createdAt ? new Date(c.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "",
        user: user
          ? {
              id: user.id,
              name: user.name ?? user.username ?? "Unknown",
              username: user.username,
              handle: user.username ? `@${user.username}` : "@unknown",
              image: user.image ?? null,
              isVerified: !!user.isVerified,
            }
          : null,
        video: video
          ? {
              id: video.id,
              title: video.title || video.description || "Untitled",
              description: video.description ?? "",
              thumbnailUrl: video.thumbnailUrl ?? null,
            }
          : null,
        videoId: c.videoId,
        userId: c.userId,
      };
    });

    return NextResponse.json({
      comments,
      total: count ?? comments.length,
      page,
      limit,
      totalPages: Math.ceil((count ?? 0) / limit),
    });
  } catch (error) {
    console.error("Admin comments GET error:", error);
    return adminError(request, "Failed to fetch comments", 500);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const body = await request.json().catch(() => ({}));
    const id = typeof body?.id === "string" ? body.id.trim() : "";
    if (!id) return adminError(request, "id is required", 400);

    const { data: before, error: fetchError } = await admin
      .from("Comment")
      .select("id, text, deletedAt, userId, videoId")
      .eq("id", id)
      .maybeSingle();
    if (fetchError) throw fetchError;
    if (!before) return adminError(request, "Comment not found", 404);
    if (before.deletedAt) return adminError(request, "Comment already deleted", 400);

    const now = new Date().toISOString();
    const { error: updateError } = await admin
      .from("Comment")
      .update({ deletedAt: now, deletedByUserId: auth.user.id })
      .eq("id", id);
    if (updateError) throw updateError;

    await logAdminAction({
      action: "comment.soft_delete",
      resourceType: "Comment",
      resourceId: id,
      before: { deletedAt: before.deletedAt },
      after: { deletedAt: now, deletedByUserId: auth.user.id },
      request,
    });
    if (before.userId) {
      const alert = commentAlert("removed", before.text);
      await notifyUser({
        userId: before.userId,
        type: "MODERATION",
        title: alert.title,
        body: alert.body,
        data: before.videoId ? { action: "comment_removed", videoId: before.videoId } : { action: "comment_removed" },
      });
    }

    return NextResponse.json({ ok: true, id, deletedAt: now });
  } catch (error) {
    console.error("Admin comment DELETE error:", error);
    return adminError(request, "Failed to delete comment", 500);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const body = await request.json().catch(() => ({}));
    const id = typeof body?.id === "string" ? body.id.trim() : "";
    const action = typeof body?.action === "string" ? body.action.toLowerCase() : "restore";
    if (!id) return adminError(request, "id is required", 400);

    const { data: before, error: fetchError } = await admin
      .from("Comment")
      .select("id, text, deletedAt, deletedByUserId, userId, videoId")
      .eq("id", id)
      .maybeSingle();
    if (fetchError) throw fetchError;
    if (!before) return adminError(request, "Comment not found", 404);

    if (action === "restore") {
      if (!before.deletedAt) return adminError(request, "Comment is not deleted", 400);
      const { error: updateError } = await admin
        .from("Comment")
        .update({ deletedAt: null, deletedByUserId: null })
        .eq("id", id);
      if (updateError) throw updateError;
      await logAdminAction({
        action: "comment.restore",
        resourceType: "Comment",
        resourceId: id,
        before: { deletedAt: before.deletedAt, deletedByUserId: before.deletedByUserId },
        after: { deletedAt: null, deletedByUserId: null },
        request,
      });
      if (before.userId) {
        const alert = commentAlert("restored", before.text);
        await notifyUser({
          userId: before.userId,
          type: "MODERATION",
          title: alert.title,
          body: alert.body,
          data: before.videoId ? { action: "comment_restored", videoId: before.videoId } : { action: "comment_restored" },
        });
      }
      return NextResponse.json({ ok: true, id, restored: true });
    }

    if (action === "delete") {
      if (before.deletedAt) return adminError(request, "Comment already deleted", 400);
      const now = new Date().toISOString();
      const { error: updateError } = await admin
        .from("Comment")
        .update({ deletedAt: now, deletedByUserId: auth.user.id })
        .eq("id", id);
      if (updateError) throw updateError;
      await logAdminAction({
        action: "comment.soft_delete",
        resourceType: "Comment",
        resourceId: id,
        before: { deletedAt: before.deletedAt },
        after: { deletedAt: now, deletedByUserId: auth.user.id },
        request,
      });
      if (before.userId) {
        const alert = commentAlert("removed", before.text);
        await notifyUser({
          userId: before.userId,
          type: "MODERATION",
          title: alert.title,
          body: alert.body,
          data: before.videoId ? { action: "comment_removed", videoId: before.videoId } : { action: "comment_removed" },
        });
      }
      return NextResponse.json({ ok: true, id, deletedAt: now });
    }

    return adminError(request, "Invalid action. Use delete or restore", 400);
  } catch (error) {
    console.error("Admin comment PATCH error:", error);
    return adminError(request, "Failed to update comment", 500);
  }
}
