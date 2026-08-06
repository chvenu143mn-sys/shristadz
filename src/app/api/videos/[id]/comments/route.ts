import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireAuth } from "@/lib/session";
import { clampLimit } from "@/lib/validate";
import { ipKey, rateLimit, rateLimitedResponse, COMMENTS } from "@/lib/rate-limit";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const supabase = await createClient();
    const { id: videoId } = await params;
    const { searchParams } = new URL(request.url);
    const cursor = searchParams.get("cursor");
    const limit = clampLimit(searchParams.get("limit"));

    let query = supabase
      .from("Comment")
      .select("id, text, createdAt, user:User(id, username, name, image, isVerified)")
      .eq("videoId", videoId)
      .order("createdAt", { ascending: false })
      .limit(limit + 1);

    if (cursor) query = query.lt("createdAt", cursor);

    const { data: comments, error } = await query;
    if (error) throw error;

    let nextCursor: string | undefined;
    if ((comments?.length ?? 0) > limit) {
      const nextComment = comments!.pop();
      nextCursor = nextComment!.id;
    }

    const formattedComments = (comments ?? []).map((comment) => ({
      id: comment.id,
      text: comment.text,
      createdAt: comment.createdAt,
      user: Array.isArray(comment.user) ? comment.user[0] : comment.user,
    }));

    return NextResponse.json({ comments: formattedComments, nextCursor });
  } catch (error) {
    console.error("Comments GET error:", error);
    return NextResponse.json({ error: "Failed to fetch comments" }, { status: 500 });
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
    const { text } = await request.json();

    if (typeof text !== "string" || text.trim().length === 0) {
      return NextResponse.json({ error: "Comment text required" }, { status: 400 });
    }
    const trimmed = text.trim();
    if (trimmed.length > 600) {
      return NextResponse.json({ error: "Comment is too long" }, { status: 400 });
    }

    const { data, error } = await supabase.rpc("add_comment", {
      p_video_id: videoId,
      p_text: trimmed,
    });

    if (error) {
      const msg = error.message;
      if (msg.toLowerCase().includes("unauthorized")) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      if (msg.toLowerCase().includes("comment text required")) {
        return NextResponse.json({ error: "Comment text required" }, { status: 400 });
      }
      throw error;
    }

    const comment = data?.comment;
    return NextResponse.json({ comment });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("Comments POST error:", error);
    return NextResponse.json({ error: "Failed to create comment" }, { status: 500 });
  }
}