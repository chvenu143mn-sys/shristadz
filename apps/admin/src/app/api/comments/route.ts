import { NextRequest, NextResponse } from "next/server";
import { logAdminAction } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminOrResponse } from "@/lib/session";
import { commentAlert, notifyUser, notifyUsers } from "@/lib/notify";

const COMMENT_STATUSES = new Set(["all", "active", "deleted"]);

function escapeIlike(value: string): string {
  return value.replace(/[%_\\]/g, "\\$&");
}

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminOrResponse(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { searchParams } = new URL(request.url);
    const status = (searchParams.get("status") ?? "all").toLowerCase();
    const q = searchParams.get("q")?.trim() ?? "";
    const pageParam = parseInt(searchParams.get("page") ?? "1", 10);
    const limitParam = parseInt(searchParams.get("limit") ?? "50", 10);
    const page = Number.isFinite(pageParam) && pageParam > 0 ? pageParam : 1;
    const limit = Number.isFinite(limitParam) ? Math.min(Math.max(limitParam, 1), 100) : 50;
    const offset = (page - 1) * limit;

    if (!COMMENT_STATUSES.has(status)) {
      return NextResponse.json({ error: "Invalid status. Allowed: all, active, deleted" }, { status: 400 });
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
    return NextResponse.json({ error: "Failed to fetch comments" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const auth = await requireAdminOrResponse(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const body = await request.json().catch(() => ({}));
    const id = typeof body?.id === "string" ? body.id.trim() : "";
    if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });

    const { data: before, error: fetchError } = await admin
      .from("Comment")
      .select("id, text, deletedAt, userId, videoId")
      .eq("id", id)
      .maybeSingle();
    if (fetchError) throw fetchError;
    if (!before) return NextResponse.json({ error: "Comment not found" }, { status: 404 });
    if (before.deletedAt) return NextResponse.json({ error: "Comment already deleted" }, { status: 400 });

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
    return NextResponse.json({ error: "Failed to delete comment" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireAdminOrResponse(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const body = await request.json().catch(() => ({}));
    const id = typeof body?.id === "string" ? body.id.trim() : "";
    const action = typeof body?.action === "string" ? body.action.toLowerCase() : "restore";
    if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });

    const { data: before, error: fetchError } = await admin
      .from("Comment")
      .select("id, text, deletedAt, deletedByUserId, userId, videoId")
      .eq("id", id)
      .maybeSingle();
    if (fetchError) throw fetchError;
    if (!before) return NextResponse.json({ error: "Comment not found" }, { status: 404 });

    if (action === "restore") {
      if (!before.deletedAt) return NextResponse.json({ error: "Comment is not deleted" }, { status: 400 });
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
      if (before.deletedAt) return NextResponse.json({ error: "Comment already deleted" }, { status: 400 });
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

    return NextResponse.json({ error: "Invalid action. Use delete or restore" }, { status: 400 });
  } catch (error) {
    console.error("Admin comment PATCH error:", error);
    return NextResponse.json({ error: "Failed to update comment" }, { status: 500 });
  }
}
