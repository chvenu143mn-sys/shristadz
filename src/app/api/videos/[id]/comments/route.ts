import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireAuth } from "@/lib/session";
import { clampLimit, isUuid, isValidGuid } from "@/lib/validate";
import { ipKey, rateLimit, rateLimitedResponse, COMMENTS } from "@/lib/rate-limit";
import { bumpSpamCounter, isCommentCooldown, isShadowBanned, isSpamText, setShadowBanned } from "@/lib/moderation";
import { apiError, applyHeaders, sharedCacheHeaders, noStoreHeaders } from "@/lib/http";
import { cachedJson, redis } from "@/lib/redis";
import { verifyTurnstileToken } from "@/lib/turnstile";
import { createAdminClient } from "@/lib/supabase/admin";

const COMMENT_GET = { limit: 120, windowMs: 60_000 } as const;

// `nextCursor` is "<ISO-8601 timestamp>|<uuid>". Only that shape is accepted.
const CURSOR_TS_PATTERN =
  /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}(?::?\d{2})?)?$/;

// Anonymous comment lists are viewer-independent  -  safe to share.
const ANON_CACHE = sharedCacheHeaders({ ttlSeconds: 60, swrSeconds: 300 });
// Logged-in lists hide blocked users via auth.uid()  -  never shared.
const USER_CACHE = noStoreHeaders();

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
    const [ipLimit, supabase, { id: videoId }] = await Promise.all([
      rateLimit({ key: `comment-get:ip:${ipKey(request)}`, ...COMMENT_GET }),
      createClient(),
      params,
    ]);
    if (!ipLimit.ok) return rateLimitedResponse(ipLimit.retryAfterMs ?? COMMENT_GET.windowMs);
    if (!isValidGuid(videoId)) return NextResponse.json({ error: "Not found" }, { status: 404 });

    // get_public_video_comments hides comments from users the viewer has blocked
    // (auth.uid() inside the RPC)  -  result is viewer-dependent, so the Redis key
    // must be scoped per viewer, never shared.
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const viewerKey = user?.id ?? "anon";

    const { searchParams } = new URL(request.url);
    const cursor = searchParams.get("cursor");
    const limit = clampLimit(searchParams.get("limit"));

    // The cursor arrives from the client, is forwarded to a `timestamptz` RPC
    // parameter and is embedded in a Redis key. A malformed one used to reach
    // Postgres (22P02) and surface as a 500, and an unbounded one would grow
    // the cache key without limit, so it is checked as an answer here.
    let cursorTs: string | null = null;
    let cursorId: string | null = null;
    if (cursor) {
      if (cursor.length > 120) {
        return NextResponse.json({ error: "Invalid cursor" }, { status: 400 });
      }
      const [ts, id] = cursor.split("|");
      if (!ts || !CURSOR_TS_PATTERN.test(ts) || Number.isNaN(Date.parse(ts))) {
        return NextResponse.json({ error: "Invalid cursor" }, { status: 400 });
      }
      // Comment ids are UUID-shaped text; a cursor id that is not can never
      // match a row, and answering it with an empty page would silently end
      // pagination instead of reporting the bad input.
      if (id && !isUuid(id)) {
        return NextResponse.json({ error: "Invalid cursor" }, { status: 400 });
      }
      cursorTs = ts;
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
        p_cursor_ts: cursorTs ?? undefined,
        p_cursor_id: cursorId ?? undefined,
        p_limit: limit,
      });
      if (error) throw error;
      const page = data as { comments?: unknown; nextCursor?: unknown } | null;
      return {
        comments: Array.isArray(page?.comments) ? page.comments : [],
        nextCursor: typeof page?.nextCursor === "string" ? page.nextCursor : undefined,
      };
    };

    // Epoch is bumped on any comment mutation; embedding it in the key makes
    // every viewer-scoped variant miss after a POST/DELETE without needing KEYS.
    const epoch = (await redis.get(`video:comments:epoch:v1:${videoId}`)) ?? "0";
    const cached = await cachedJson(
      `video:comments:v1:${viewerKey}:${epoch}:${videoId}:${cursor ?? "first"}:${limit}`,
      60,
      fetchComments
    );
    if (!cached) return NextResponse.json({ error: "Not found" }, { status: 404 });
    // Anonymous comment lists are viewer-independent  -  safe to share.
    return applyHeaders(
      NextResponse.json(cached),
      viewerKey === "anon" ? ANON_CACHE : USER_CACHE
    );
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
    const body = (await request.json().catch(() => null)) as {
      text?: unknown;
      turnstileToken?: unknown;
      idempotencyKey?: unknown;
    } | null;
    const text = body?.text;
    const idempotencyKey =
      request.headers.get("idempotency-key") ??
      (typeof body?.idempotencyKey === "string" ? body.idempotencyKey : null);

    // Blocked users (either direction) cannot see or post on each other's
    // comment threads.
    const { data: detail } = await supabase.rpc("get_video_detail", {
      p_video_id: videoId,
    });
    if (!detail) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const detailRec = detail as Record<string, unknown>;
    const detailCreator = detailRec["creator"] as { id?: unknown } | null;
    const fallbackCreatorId =
      typeof detailRec["creatorId"] === "string"
        ? (detailRec["creatorId"] as string)
        : typeof detailCreator?.id === "string"
          ? detailCreator.id
          : null;

    const { data: video } = await supabase
      .from("Video")
      .select("creatorId")
      .eq("id", videoId)
      .single();
    const creatorId = video?.creatorId ?? fallbackCreatorId;
    if (!creatorId) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const [blockedByCreator, creatorBlocked] = await Promise.all([
      supabase.rpc("is_user_blocked", { p_blocker_id: creatorId, p_target_id: user.id }),
      supabase.rpc("is_user_blocked", { p_blocker_id: user.id, p_target_id: creatorId }),
    ]);
    if (blockedByCreator.data || creatorBlocked.data) {
      return NextResponse.json({ error: "You can't comment here" }, { status: 403 });
    }

    if (typeof text !== "string" || text.trim().length === 0) {
      return NextResponse.json({ error: "Comment text required" }, { status: 400 });
    }
    const turnstileToken =
      request.headers.get("cf-turnstile-response") ??
      (typeof body?.turnstileToken === "string" ? body.turnstileToken : null);
    if (!(await verifyTurnstileToken(turnstileToken))) {
      return NextResponse.json({ error: "Human check required" }, { status: 403 });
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

    if (idempotencyKey) {
      if (idempotencyKey.length < 16 || idempotencyKey.length > 128) {
        return NextResponse.json({ error: "Invalid idempotency key" }, { status: 400 });
      }
      const admin = createAdminClient();
      const { data: replay } = await admin.rpc("claim_comment_idempotency", {
        p_key: idempotencyKey,
        p_user_id: user.id,
      });
      if (replay) return NextResponse.json({ comment: replay });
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

    const created = data as { comment?: unknown } | null;
    const comment = created?.comment;
    if (idempotencyKey) {
      await createAdminClient()
        .rpc("finalize_comment_idempotency", {
          p_key: idempotencyKey,
          p_response: (comment ?? null) as never,
        })
        .then(
          () => undefined,
          () => undefined
        );
    }
    // Bump the per-video comment epoch so every viewer-scoped GET key
    // (video:comments:v1:<viewer>:<videoId>:<cursor>:<limit>) misses and refetches.
    await redis.incr(`video:comments:epoch:v1:${videoId}`);
    return NextResponse.json({ comment });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("Comments POST error:", error);
    return apiError(request, "Failed to create comment", 500, "INTERNAL");
  }
}