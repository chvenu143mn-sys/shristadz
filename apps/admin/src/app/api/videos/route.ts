import { NextRequest, NextResponse } from "next/server";
import { logAdminAction } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminOrResponse } from "@/lib/session";
import { isInSet, VIDEO_STATUSES } from "@/lib/validate";
import { notifyUser, videoStatusAlert } from "@/lib/notify";
import { isPriorityCreator, sortByPriority } from "@/lib/priority";

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminOrResponse(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");
    const q = searchParams.get("q")?.toLowerCase();

    let query = admin
      .from("Video")
      .select(`
        id, title, description, thumbnailUrl, status, viewCount, likeCount, commentCount, createdAt,
        creator:User!Video_creatorId_fkey(id, name, username, image, plan, "planStatus"),
        category:Category(name)
      `)
      .order("createdAt", { ascending: false })
      .limit(100);
    if (status && status !== "all") query = query.eq("status", status.toUpperCase());

    const { data: videos, error } = await query;
    if (error) throw error;

    const reviewQueue =
      status?.toLowerCase() === "pending" || status?.toLowerCase() === "flagged";
    const ordered = reviewQueue
      ? sortByPriority(
          videos ?? [],
          (v: any) => {
            const creator = Array.isArray(v.creator) ? v.creator[0] : v.creator;
            return isPriorityCreator(creator?.plan, creator?.planStatus);
          },
          (v: any) => v.createdAt ?? ""
        )
      : (videos ?? []);

    const rows = ordered
      .map((v: any) => {
        const creator = Array.isArray(v.creator) ? v.creator[0] : v.creator;
        const category = Array.isArray(v.category) ? v.category?.[0] : v.category;
        return {
          id: v.id,
          caption: v.title || v.description || "Untitled",
          creator: creator?.name || creator?.username || "Unknown",
          creatorId: creator?.id,
          priority: isPriorityCreator(creator?.plan, creator?.planStatus),
          category: category?.name ?? null,
          views: v.viewCount ?? 0,
          likes: v.likeCount ?? 0,
          status: v.status.toLowerCase(),
          uploaded: v.createdAt ? new Date(v.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "",
        };
      })
      .filter((v: any) => !q || v.caption.toLowerCase().includes(q) || v.creator.toLowerCase().includes(q));

    return NextResponse.json({ videos: rows, total: rows.length });
  } catch (error) {
    console.error("Admin videos API error:", error);
    return NextResponse.json({ error: "Failed to fetch videos" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireAdminOrResponse(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { id, status } = await request.json();
    if (!id || !status) return NextResponse.json({ error: "id and status are required" }, { status: 400 });
    if (!isInSet(status, VIDEO_STATUSES)) {
      return NextResponse.json({ error: "Invalid status" }, { status: 400 });
    }

    const nextStatus = status.toUpperCase();
    const { data: before } = await admin
      .from("Video")
      .select('status, "creatorId", title')
      .eq("id", id)
      .maybeSingle();
    const { error } = await admin.from("Video").update({ status: nextStatus }).eq("id", id);
    if (error) throw error;
    await logAdminAction({
      action: "video.status.update",
      resourceType: "Video",
      resourceId: id,
      before: { status: before?.status },
      after: { status: nextStatus },
      request,
    });
    if (before?.creatorId && before.status !== nextStatus) {
      const alert = videoStatusAlert(nextStatus, before.title);
      if (alert) {
        await notifyUser({
          userId: before.creatorId,
          type: "MODERATION",
          title: alert.title,
          body: alert.body,
          data:
            nextStatus === "PUBLISHED"
              ? { action: nextStatus, videoId: id }
              : { action: nextStatus },
        });
      }
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Admin video update error:", error);
    return NextResponse.json({ error: "Failed to update video" }, { status: 500 });
  }
}
