import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireAuth } from "@/lib/session";
import { validateDealInput } from "@/lib/deals";
import { DEAL_POST, ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";

export async function POST(request: NextRequest) {
  try {
    const ip = ipKey(request);
    const rlUser = await rateLimit({ key: `deals:post:ip:${ip}`, ...DEAL_POST });
    if (!rlUser.ok) return rateLimitedResponse(rlUser.retryAfterMs ?? DEAL_POST.windowMs);

    const user = await requireAuth();
    const rl = await rateLimit({ key: `deals:post:user:${user.id}`, ...DEAL_POST });
    if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? DEAL_POST.windowMs);

    if (user.role !== "BRAND") {
      return NextResponse.json({ error: "Only brand accounts can post deals" }, { status: 403 });
    }

    const supabase = await createClient();
    const { data: profileComplete, error: pcError } = await supabase.rpc("brand_profile_complete", {
      p_user_id: user.id,
    });
    if (pcError) throw pcError;
    if (profileComplete !== true) {
      return NextResponse.json(
        { error: "Complete your brand profile before posting deals", code: "BRAND_PROFILE_INCOMPLETE" },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = validateDealInput(body);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const { data, error } = await supabase
      .from("Deal")
      .insert({
        "brandId": user.id,
        "createdBy": user.id,
        status: "PENDING_REVIEW",
        ...parsed.value,
      })
      .select("id, status")
      .single();

    if (error) {
      console.error("[deals] brand insert failed:", error.message);
      return NextResponse.json({ error: "Failed to create deal" }, { status: 500 });
    }

    return NextResponse.json({ deal: data }, { status: 201 });
  } catch (err) {
    if (err instanceof Error && err.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("[deals] post error:", err);
    return NextResponse.json({ error: "Failed to create deal" }, { status: 500 });
  }
}
