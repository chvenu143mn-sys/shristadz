import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAuth } from "@/lib/session";
import { validateDealInput } from "@/lib/deals";
import { DEAL_POST, ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";

// Default category slug for deals when none specified
const DEFAULT_CATEGORY_SLUG = "main";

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

    // Get the category slug - from input or default
    const categorySlug = (() => {
      const bodyData = body as any;
      return bodyData?.category_slug || bodyData?.categoryId || DEFAULT_CATEGORY_SLUG;
    })();

    // Check available slots and reserve using admin client
    const admin = createAdminClient();
    
    // Try to get category slots info
    const { data: slotInfo, error: slotError } = await admin.rpc("get_category_slots", {
      p_category_slug: categorySlug,
    });

    if (slotInfo && Array.isArray(slotInfo) && slotInfo.length > 0) {
      const available = (slotInfo[0] as { available?: number }).available;
      const total = (slotInfo[0] as { total?: number }).total;
      
      if (typeof available === "number" && available <= 0) {
        return NextResponse.json(
          {
            error: `No slots available in "${categorySlug}" category. Admin has set the quota to ${total || 0} slots.`,
            code: "CATEGORY_SLOTS_EXHAUSTED",
          },
          { status: 403 }
        );
      }
    }

    // Reserve the slot for this brand
    const { data: slotIdResult, error: reserveError } = await admin.rpc("reserve_deal_post", {
      p_user_id: user.id,
      p_category_slug: categorySlug,
    });

    if (reserveError) {
      console.error("[deals] reserve_deal_post error:", reserveError.message);
      return NextResponse.json(
        { error: "Failed to reserve deal slot. Try again.", code: "SLOT_RESERVATION_FAILED" },
        { status: 500 }
      );
    }

    // The RPC returns a string (slot ID) on success, or null on failure
    const slotId = typeof slotIdResult === "string" ? slotIdResult : null;
    
    if (!slotId) {
      return NextResponse.json(
        { error: "Unable to reserve slot. Try again.", code: "SLOT_RESERVATION_FAILED" },
        { status: 403 }
      );
    }

    // Create the deal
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
      console.error("[deals] deal insert failed:", error.message);
      // Release the slot since deal creation failed
      try {
        await admin.rpc("release_deal_post", {
          p_user_id: user.id,
          p_category_slug: categorySlug,
        });
      } catch {
        // Ignore errors in cleanup
      }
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