import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireAuth } from "@/lib/session";
import { ipKey, rateLimit, rateLimitedResponse, REPORT } from "@/lib/rate-limit";
import { clampLimit, isValidGuid } from "@/lib/validate";
import { REPORT_REASONS } from "@/lib/report-reasons";

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    const [userLimit, ipLimit] = await Promise.all([
      rateLimit({ key: `report:user:${user.id}`, ...REPORT }),
      rateLimit({ key: `report:ip:${ipKey(request)}`, ...REPORT }),
    ]);
    if (!userLimit.ok) return rateLimitedResponse(userLimit.retryAfterMs ?? REPORT.windowMs);
    if (!ipLimit.ok) return rateLimitedResponse(ipLimit.retryAfterMs ?? REPORT.windowMs);

    const supabase = await createClient();
    const body = await request.json().catch(() => null);
    const { videoId, productId, commentId, profileId, creatorId, messageId, reason, description } = body ?? {};

    const hasVideoId = typeof videoId === "string" && videoId.length > 0 && videoId.length <= 64;
    const hasProductId = typeof productId === "string" && productId.length > 0 && productId.length <= 64;
    const hasCommentId = typeof commentId === "string" && commentId.length > 0 && commentId.length <= 64;
    const hasProfileId = typeof profileId === "string" && profileId.length > 0 && profileId.length <= 64;
    const hasCreatorId = typeof creatorId === "string" && creatorId.length > 0 && creatorId.length <= 64;
    const hasMessageId = typeof messageId === "string" && messageId.length > 0 && messageId.length <= 64;

    const idCount = [hasVideoId, hasProductId, hasCommentId, hasProfileId, hasCreatorId, hasMessageId].filter(Boolean).length;
    if (idCount !== 1) {
      return NextResponse.json(
        { error: "Exactly one of videoId, productId, commentId, profileId, creatorId, or messageId is required" },
        { status: 400 }
      );
    }
    // The DB enforces a fixed reason vocabulary (Report_reason_check). Validating it
    // here turns a constraint violation into a 400 instead of a 500.
    const reasonId = typeof reason === "string" ? reason.trim().toLowerCase() : "";
    if (!reasonId || !REPORT_REASONS.some((r) => r.id === reasonId)) {
      return NextResponse.json({ error: "Valid reason is required" }, { status: 400 });
    }

    const cleanDescription =
      typeof description === "string" ? description.trim().slice(0, 1000) || null : null;

    // Check for duplicate report (same user, same target, same reason within 24 hours)
    const targetColumn = hasVideoId ? "videoId" : hasProductId ? "productId" : hasCommentId ? "commentId" : hasProfileId ? "profileId" : hasCreatorId ? "creatorId" : "messageId";
    const targetValue = hasVideoId ? videoId : hasProductId ? productId : hasCommentId ? commentId : hasProfileId ? profileId : hasCreatorId ? creatorId : messageId;

    const { data: existingReport } = await supabase
      .from("Report")
      .select("id")
      .eq("reporterId", user.id)
      .eq(targetColumn, targetValue!)
      .eq("reason", reasonId)
      .gte("createdAt", new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString())
      .maybeSingle();

    if (existingReport) {
      return NextResponse.json(
        { error: "You have already reported this content for this reason" },
        { status: 409 }
      );
    }

    const insertData: Record<string, any> = {
      id: crypto.randomUUID(),
      reporterId: user.id,
      reason: reasonId,
      description: cleanDescription,
    };
    insertData[targetColumn] = targetValue;

    const { error } = await supabase.from("Report").insert(insertData);

    if (error) {
      console.error("Report insert error:", error);
      return NextResponse.json({ error: "Failed to submit report" }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof Error && err.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("Report API error:", err);
    return NextResponse.json({ error: "Failed to submit report" }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();
    const supabase = await createClient();
    const { searchParams } = new URL(request.url);
    const cursor = searchParams.get("cursor");
    const limit = clampLimit(searchParams.get("limit"), 50);

    let query = supabase
      .from("Report")
      .select(
        `id, reason, description, status, createdAt,
         reporter:User!reporterId(id, username, name, image)`,
        { count: "exact" }
      )
      .eq("reporterId", user.id)
      .order("createdAt", { ascending: false })
      .limit(limit);

    if (cursor) {
      // "<createdAt>|<id>"; an unparseable cursor would reach PostgREST and be
      // reported as a generic 500, so treat it as "first page" instead.
      const [ts, id] = cursor.split("|");
      if (ts && id && !Number.isNaN(Date.parse(ts)) && isValidGuid(id)) {
        query = query.lt("createdAt", ts).lte("id", id);
      }
    }

    const { data, error, count } = await query;
    if (error) throw error;

    return NextResponse.json({
      reports: data ?? [],
      nextCursor:
        data.length === limit
          ? `${data[data.length - 1].createdAt}|${data[data.length - 1].id}`
          : null,
    });
  } catch (err) {
    if (err instanceof Error && err.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("Reports GET error:", err);
    return NextResponse.json({ error: "Failed to fetch reports" }, { status: 500 });
  }
}