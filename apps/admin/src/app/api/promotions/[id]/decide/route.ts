import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { logAdminAction } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";

type DecideResult = {
  ok?: boolean;
  status?: string;
  targetUserId?: string;
  conflict?: boolean;
  forbidden?: boolean;
  notFound?: boolean;
  alreadyAdmin?: boolean;
  suspended?: boolean;
};

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();

    const { id } = await params;
    const body = await request.json();
    if (typeof body?.approve !== "boolean") {
      return adminError(request, "approve is required", 400);
    }
    const note = typeof body?.decisionNote === "string" && body.decisionNote.trim()
      ? body.decisionNote.trim().slice(0, 500)
      : null;

    const { data, error } = await admin.rpc("decide_promotion_request", {
      p_request_id: id,
      p_approve: body.approve,
      p_decided_by: auth.user.id,
      p_decision_note: note,
    });
    if (error) throw error;

    const result = data as DecideResult;
    if (result.conflict) {
      return adminError(request, "Request is not pending or was already decided", 409);
    }
    if (result.forbidden) {
      return adminError(request, "You cannot decide a request you filed", 403);
    }
    if (result.notFound) {
      return adminError(request, "Request or target user not found", 404);
    }
    if (result.alreadyAdmin) {
      return adminError(request, "Target is already an admin", 400);
    }
    if (result.suspended) {
      return adminError(request, "Target is suspended", 409);
    }
    if (!result.ok) {
      throw new Error("Unexpected RPC result");
    }

    await logAdminAction({
      action: body.approve ? "promotion.approve" : "promotion.reject",
      resourceType: "AdminPromotionRequest",
      resourceId: id,
      after: { status: result.status, targetUserId: result.targetUserId, decisionNote: note },
      request,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Admin promotion decide error:", error);
    return adminError(request, "Failed to decide promotion request", 500);
  }
}
