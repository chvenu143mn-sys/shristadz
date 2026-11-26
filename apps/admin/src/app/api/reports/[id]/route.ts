import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";
import { getBunnySignedAssetUrls } from "@/lib/bunny-signed-assets";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { id } = await params;

    const { data: report, error } = await admin
      .from("Report")
      .select(`
        id, reason, description, status, createdAt, admin_note, reviewed_at, reviewed_by,
        "commentId", "profileId", "creatorId",
        reporter:User!Report_reporterId_fkey(id, name, username, image),
        video:Video(id, title, description, "creatorId", "thumbnailUrl", "videoUrl"),
        product:ProductLink(id, title),
        reviewer:User!Report_reviewed_by_fkey(id, name, username)
      `)
      .eq("id", id)
      .maybeSingle();

    if (error) throw error;
    if (!report) {
      return adminError(request, "Report not found", 404);
    }

    let comment: any = null;
    if (report.commentId) {
      const { data } = await admin.from("Comment").select("id, text").eq("id", report.commentId).maybeSingle();
      comment = data;
    }
    const targetUserIds = [report.profileId, report.creatorId].filter((id): id is string => Boolean(id));
    const targetUsers: any[] = targetUserIds.length
      ? (await admin.from("User").select("id, username, name").in("id", targetUserIds)).data ?? []
      : [];
    const userMap = new Map(targetUsers.map((u: any) => [u.id, u]));

    const reporter = Array.isArray(report.reporter) ? report.reporter[0] : report.reporter;
    const video = Array.isArray(report.video) ? report.video[0] : report.video;
    const product = Array.isArray(report.product) ? report.product[0] : report.product;
    const profile = report.profileId ? userMap.get(report.profileId) : undefined;
    const creator = report.creatorId ? userMap.get(report.creatorId) : undefined;
    const reviewer = Array.isArray(report.reviewer) ? report.reviewer[0] : report.reviewer;

    // Deep links: a moderator has to be able to jump from the report to the
    // actual video and creator instead of hunting the id in another console.
    let videoCreatorUsername: string | null = null;
    if (video?.creatorId) {
      const known = userMap.get(video.creatorId);
      if (known) {
        videoCreatorUsername = known.username ?? null;
      } else {
        const { data } = await admin
          .from("User")
          .select("id, username")
          .eq("id", video.creatorId)
          .maybeSingle();
        videoCreatorUsername = (data as { username?: string } | null)?.username ?? null;
      }
    }

    // Signed thumbnail: the pull zone enforces a directory token, so the raw
    // stored URL 403s in an <img>. Degrade to the stored URL on failure.
    let signedThumb: string | null = null;
    if (video?.videoUrl) {
      try {
        signedThumb = (await getBunnySignedAssetUrls(video.videoUrl))?.thumbnailUrl ?? null;
      } catch {
        signedThumb = null;
      }
    }

    let target = "Unknown";
    let targetType = "unknown";

    if (video?.id) {
      target = video.title || video.description || "Video";
      targetType = "video";
    } else if (product?.id) {
      target = product.title || "Product";
      targetType = "product";
    } else if (comment?.id) {
      target = comment.text?.slice(0, 100) || "Comment";
      targetType = "comment";
    } else if (profile?.id) {
      target = profile.name || profile.username || "Profile";
      targetType = "profile";
    } else if (creator?.id) {
      target = creator.name || creator.username || "Creator";
      targetType = "creator";
    } else {
      target = "Account reported";
      targetType = "account";
    }

    return NextResponse.json({
      report: {
        id: report.id,
        reporter: reporter?.name || reporter?.username || "Unknown",
        target,
        targetType,
        reason: report.reason,
        description: report.description,
        status: report.status.toLowerCase(),
        createdAt: report.createdAt,
        adminNote: report.admin_note,
        reviewedAt: report.reviewed_at,
        reviewedBy: reviewer?.name || reviewer?.username,
        videoId: video?.id ?? null,
        videoCreatorId: video?.creatorId ?? null,
        videoCreatorUsername,
        videoThumbnail: signedThumb ?? video?.thumbnailUrl ?? null,
      },
    });
  } catch (error) {
    console.error("Admin report detail API error:", error);
    return adminError(request, "Failed to fetch report", 500);
  }
}