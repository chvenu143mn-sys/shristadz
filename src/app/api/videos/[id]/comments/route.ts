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

    let cursorTs: string | null = null;
    let cursorId: string | null = null;
    if (cursor) {
      const [ts, id] = cursor.split("|");
      cursorTs = ts || null;
      cursorId = id || null;
    }

    const { data, error } = await supabase.rpc("get_video_comments", {
      p_video_id: videoId,
      p_cursor_ts: cursorTs,
      p_cursor_id: cursorId,
      p_limit: limit,
    });
    if (error) throw error;

    return NextResponse.json({
      comments: data?.comments ?? [],
      nextCursor: data?.nextCursor ?? undefined,
    });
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