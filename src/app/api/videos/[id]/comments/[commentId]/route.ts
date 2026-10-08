import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireAuth } from "@/lib/session";
import { isValidGuid } from "@/lib/validate";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { apiError } from "@/lib/http";
import { redis } from "@/lib/redis";

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; commentId: string }> }
) {
  try {
    const [auth, ipLimit] = await Promise.all([
      requireAuth().then(
        (u) => ({ ok: true as const, user: u, error: null as unknown }),
        (error) => ({ ok: false as const, user: null, error })
      ),
      rateLimit({
        key: `comment-delete:ip:${ipKey(request)}`,
        limit: 30,
        windowMs: 60_000,
      }),
    ]);
    if (!auth.ok) throw auth.error;
    if (!ipLimit.ok) return rateLimitedResponse(ipLimit.retryAfterMs ?? 60_000);

    const { id: videoId, commentId } = await params;
    if (!isValidGuid(videoId) || !isValidGuid(commentId)) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const supabase = await createClient();
    const { error } = await supabase.rpc("delete_comment", { p_comment_id: commentId });
    if (error) {
      const msg = error.message?.toLowerCase() ?? "";
      if (msg.includes("unauthorized")) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      if (msg.includes("not found")) {
        return NextResponse.json({ error: "Not found" }, { status: 404 });
      }
      return apiError(request, "Failed to delete comment", 500, "INTERNAL");
    }

    // Bump the per-video comment epoch so viewer-scoped GET caches refetch.
    await redis.incr(`video:comments:epoch:v1:${videoId}`);

    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("Comment DELETE error:", error);
    return apiError(request, "Failed to delete comment", 500, "INTERNAL");
  }
}