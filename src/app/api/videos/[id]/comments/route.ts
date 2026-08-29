import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireAuth } from "@/lib/session";
import { clampLimit, isValidGuid } from "@/lib/validate";
import { ipKey, rateLimit, rateLimitedResponse, COMMENTS } from "@/lib/rate-limit";
import { bumpSpamCounter, isCommentCooldown, isShadowBanned, isSpamText, setShadowBanned } from "@/lib/moderation";
import { apiError } from "@/lib/http";
import { cachedJson, redis } from "@/lib/redis";

const COMMENT_GET = { limit: 120, windowMs: 60_000 } as const;

function fakeShadowComment(videoId: string, text: string, user: { id: string; name: string | null; username: string | null; image?: string | null }) {
  return {
    id: `temp-${Math.random().toString(36).slice(2, 10)}`,
    videoId,
    text,
    createdAt: new Date().toISOString(),
    user: { id: user.id, name: user.name ?? user.username ?? "user", username: user.username ?? "user", image: user.image ?? null },
    likeCount: 0,
    isLiked: false,
    isCreator: false,
    replyCount: 0,
  };
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ipLimit = await rateLimit({ key: `comment-get:ip:${ipKey(request)}`, ...COMMENT_GET });
    if (!ipLimit.ok) return rateLimitedResponse(ipLimit.retryAfterMs ?? COMMENT_GET.windowMs);
    const supabase = await createClient();
    const { id: videoId } = await params;
    if (!isValidGuid(videoId)) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const { searchParams } = new URL(request.url);
    const cursor = searchParams.get("cursor");
    const limit = clampLimit(searchParams.get("limit"));

    let cursorTs: string | null = null;
    let cursorId: string | null = null;
    if (cursor) {
      const [ts, id] = cursor.split("|");
      cursorTs = ts || null;
      cursorId = id || null;
    }

    const fetchComments = async () => {
      // Visibility gate: hidden drafts, private/unlisted videos, deleted videos,
      // and videos from accounts we've blocked are all 404 here.
      const { data: video, error: videoError } = await supabase.rpc("get_video_detail", {
        p_video_id: videoId,
      });
      if (videoError || !video) {
        return null;
      }

      const { data, error } = await supabase.rpc("get_public_video_comments", {
        p_video_id: videoId,
        p_cursor_ts: cursorTs,
        p_cursor_id: cursorId,
        p_limit: limit,
      });
      if (error) throw error;
      return {
        comments: data?.comments ?? [],
        nextCursor: data?.nextCursor ?? undefined,
      };
    };

    const cached = await cachedJson(`video:comments:v1:${videoId}:${cursor ?? "first"}:${limit}`, 60, fetchComments);
    if (!cached) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json(cached);
  } catch (error) {
    console.error("Comments GET error:", error);
    return apiError(request, "Failed to fetch comments", 500, "INTERNAL");
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const [userLimit, ipLimit] = await Promise.all([
      rateLimit({ key: `comment:user:${user.id}`, ...COMMENTS }),
      rateLimit({ key: `comment:ip:${ipKey(request)}`, ...COMMENTS }),
    ]);
    if (!userLimit.ok) return rateLimitedResponse(userLimit.retryAfterMs ?? COMMENTS.windowMs);
    if (!ipLimit.ok) return rateLimitedResponse(ipLimit.retryAfterMs ?? COMMENTS.windowMs);
    const supabase = await createClient();
    const { id: videoId } = await params;
    if (!isValidGuid(videoId)) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const { text } = await request.json();

    // Blocked users (either direction) cannot see or post on each other's
    // comment threads.
    const { data: video } = await supabase
      .from("Video")
      .select("creatorId")
      .eq("id", videoId)
      .single();
    if (!video?.creatorId) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const [blockedByCreator, creatorBlocked] = await Promise.all([
      supabase.rpc("is_user_blocked", { p_blocker_id: video.creatorId, p_target_id: user.id }),
      supabase.rpc("is_user_blocked", { p_blocker_id: user.id, p_target_id: video.creatorId }),
    ]);
    if (blockedByCreator.data || creatorBlocked.data) {
      return NextResponse.json({ error: "You can't comment here" }, { status: 403 });
    }

    if (typeof text !== "string" || text.trim().length === 0) {
      return NextResponse.json({ error: "Comment text required" }, { status: 400 });
    }
    const trimmed = text.trim();
    if (trimmed.length > 600) {
      return NextResponse.json({ error: "Comment is too long" }, { status: 400 });
    }

    if (await isShadowBanned(user.id)) {
      return NextResponse.json({ comment: fakeShadowComment(videoId, trimmed, user) });
    }

    if (await isCommentCooldown(user.id, trimmed)) {
      return NextResponse.json({ error: "You're commenting too fast" }, { status: 429 });
    }

    const spam = isSpamText(trimmed);
    if (spam.hasUrl || spam.matchedPhrases.length > 0) {
      if (await bumpSpamCounter(user.id)) {
        await setShadowBanned(user.id);
        return NextResponse.json({ comment: fakeShadowComment(videoId, trimmed, user) });
      }
    }

    const { data, error } = await supabase.rpc("add_comment", {
      p_video_id: videoId,
      p_text: trimmed,
    });

    if (error) {
      const msg = error.message;
      if (msg.toLowerCase().includes("video not found")) {
        return NextResponse.json({ error: "Not found" }, { status: 404 });
      }
      if (msg.toLowerCase().includes("comments are turned off")) {
        return NextResponse.json({ error: "Comments are turned off for this video" }, { status: 403 });
      }
      if (msg.toLowerCase().includes("unauthorized")) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      if (msg.toLowerCase().includes("comment text required")) {
        return NextResponse.json({ error: "Comment text required" }, { status: 400 });
      }
      throw error;
    }

    const comment = data?.comment;
    await redis.del(`video:comments:v1:${videoId}:first:50`);
    return NextResponse.json({ comment });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("Comments POST error:", error);
    return apiError(request, "Failed to create comment", 500, "INTERNAL");
  }
}