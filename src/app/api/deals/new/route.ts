import { NextRequest, NextResponse } from "next/server";
import { jsonError } from "@/lib/http";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAuth } from "@/lib/session";
import { validateDealInput } from "@/lib/deals";
import { releaseDealSlot, reserveDealSlot } from "@/lib/entitlements";
import { isPlanId, planEntitlements } from "@/lib/entitlements/types";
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

    // Brand posting is paused: only admins may create deals for now.
    if (user.role !== "ADMIN" && !user.isAdmin) {
      return jsonError("Only admins can post deals right now", 403);
    }

    const supabase = await createClient();
    const { data: profileComplete, error: pcError } = await supabase.rpc("brand_profile_complete", {
      p_user_id: user.id,
    });
    if (pcError) throw pcError;
    if (profileComplete !== true) {
      return jsonError("Complete your brand profile before posting deals", 403, "BRAND_PROFILE_INCOMPLETE");
    }

    // SP1 §14: deals are a paid-plan feature. The per-plan ceiling is 0 on FREE,
    // so a free brand is rejected BEFORE any slot is reserved  -  the category slot
    // pool must never be consumed by an account that cannot post at all.
    const admin = createAdminClient();
    const { data: planRow, error: planError } = await admin
      .from("User")
      .select('id, plan, "planStatus"')
      .eq("id", user.id)
      .maybeSingle();
    if (planError) throw planError;
    const plan = isPlanId(planRow?.plan) ? planRow.plan : "FREE";
    if (planEntitlements(plan).dealLimit <= 0) {
      return jsonError("Deal posting requires an active subscription. Upgrade your plan to post deals.", 403, "DEAL_PLAN_REQUIRED");
    }

    const body = await request.json().catch(() => null);
    const parsed = validateDealInput(body);
    if (!parsed.ok) {
      return jsonError(parsed.error, 400);
    }

    // Get the category slug - from input or default
    const categorySlug = (() => {
      const bodyData = body as any;
      return bodyData?.category_slug || bodyData?.categoryId || DEFAULT_CATEGORY_SLUG;
    })();

    // Reserve the slot. The RPC is the authority on availability (it takes the
    // row lock), so a null result means the category quota is exhausted.
    let slotId: string | null = null;
    try {
      slotId = await reserveDealSlot(user.id, categorySlug);
    } catch (err) {
      console.error("[deals] reserve_deal_post error:", err instanceof Error ? err.message : err);
      return jsonError("Failed to reserve deal slot. Try again.", 500, "SLOT_RESERVATION_FAILED");
    }

    if (!slotId) {
      return jsonError(`You have reached your deal limit in "${categorySlug}". Upgrade your plan or try again next cycle.`, 403, "DEAL_LIMIT_REACHED");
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
      await releaseDealSlot(user.id, categorySlug).catch((err) => {
        console.error("[deals] slot release failed:", err instanceof Error ? err.message : err);
      });
      return jsonError("Failed to create deal", 500);
    }

    return NextResponse.json({ deal: data }, { status: 201 });
  } catch (err) {
    if (err instanceof Error && err.message === "Unauthorized") {
      return jsonError("Unauthorized", 401);
    }
    console.error("[deals] post error:", err);
    return jsonError("Failed to create deal", 500);
  }
}