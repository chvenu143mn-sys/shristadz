import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireAuth } from "@/lib/session";
import { ipKey, rateLimit, rateLimitedResponse, REPORT } from "@/lib/rate-limit";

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
    const { videoId, productId, reason, description } = body ?? {};
    const hasVideoId = typeof videoId === "string" && videoId.length > 0 && videoId.length <= 64;
    const hasProductId = typeof productId === "string" && productId.length > 0 && productId.length <= 64;

    if (hasVideoId === hasProductId) {
      return NextResponse.json(
        { error: "videoId and reason are required" },
        { status: 400 }
      );
    }
    if (!reason || typeof reason !== "string" || reason.length > 100) {
      return NextResponse.json({ error: "videoId and reason are required" }, { status: 400 });
    }
    const cleanDescription =
      typeof description === "string" ? description.trim().slice(0, 1000) || null : null;

    const { error } = await supabase.from("Report").insert({
      id: crypto.randomUUID(),
      ...(hasProductId ? { productId } : { videoId }),
      reporterId: user.id,
      reason,
      description: cleanDescription,
    });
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