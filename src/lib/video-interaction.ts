import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireAuth } from "@/lib/session";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { isValidGuid } from "@/lib/validate";

export type InteractionLimit = { limit: number; windowMs: number };

type CounterColumn = "likeCount" | "saveCount";

export type VideoInteractionOptions = {
  action: "like" | "save" | "share";
  rpc: "toggle_like" | "toggle_save" | "increment_share_count";
  limit: InteractionLimit;
  toggle?: { boolField: "liked" | "saved"; counterColumn: CounterColumn };
  logLabel: string;
  failureMessage: string;
};

export async function handleVideoInteraction(
  request: NextRequest,
  params: Promise<{ id: string }>,
  options: VideoInteractionOptions
): Promise<NextResponse> {
  const { action, rpc, limit, toggle, logLabel, failureMessage } = options;
  try {
    const user = await requireAuth();
    const [userLimit, ipLimit] = await Promise.all([
      rateLimit({ key: `${action}:user:${user.id}`, ...limit }),
      rateLimit({ key: `${action}:ip:${ipKey(request)}`, ...limit }),
    ]);
    if (!userLimit.ok) return rateLimitedResponse(userLimit.retryAfterMs ?? limit.windowMs);
    if (!ipLimit.ok) return rateLimitedResponse(ipLimit.retryAfterMs ?? limit.windowMs);
    const supabase = await createClient();
    const { id: videoId } = await params;
    if (!isValidGuid(videoId)) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const { data, error } = await supabase.rpc(rpc, {
      p_video_id: videoId,
    });

    if (error) {
      const msg = error.message;
      if (msg.toLowerCase().includes("unauthorized")) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      throw error;
    }

    const result = (data ?? {}) as Record<string, unknown>;

    if (!toggle) {
      return NextResponse.json({
        counted: result.counted ?? false,
        shareCount: (result.shareCount ?? null) as number | null,
      });
    }

    const boolField = result[toggle.boolField] ?? false;
    const count = await readCounter(supabase, videoId, toggle.counterColumn, action);
    return NextResponse.json({
      [toggle.boolField]: boolField,
      ...(count === null ? {} : { [toggle.counterColumn]: count }),
    });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error(`${logLabel} API error:`, error);
    return NextResponse.json({ error: failureMessage }, { status: 500 });
  }
}

async function readCounter(
  supabase: Awaited<ReturnType<typeof createClient>>,
  videoId: string,
  column: CounterColumn,
  action: string
): Promise<number | null> {
  try {
    const { data: row } = await supabase
      .from("Video")
      .select(column)
      .eq("id", videoId)
      .maybeSingle();
    const value = (row as Record<string, unknown> | null)?.[column];
    if (row && typeof value === "number") return value;
    return null;
  } catch (err) {
    console.error(`[${action}] authoritative count read failed:`, err);
    return null;
  }
}