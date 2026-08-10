import { NextRequest, NextResponse } from "next/server";
import { logAdminAction } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminOrResponse } from "@/lib/session";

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
    const auth = await requireAdminOrResponse(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();

    const { id } = await params;
    const body = await request.json();
    if (typeof body?.approve !== "boolean") {
      return NextResponse.json({ error: "approve is required" }, { status: 400 });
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
      return NextResponse.json({ error: "Request is not pending or was already decided" }, { status: 409 });
    }
    if (result.forbidden) {
      return NextResponse.json({ error: "You cannot decide a request you filed" }, { status: 403 });
    }
    if (result.notFound) {
      return NextResponse.json({ error: "Request or target user not found" }, { status: 404 });
    }
    if (result.alreadyAdmin) {
      return NextResponse.json({ error: "Target is already an admin" }, { status: 400 });
    }
    if (result.suspended) {
      return NextResponse.json({ error: "Target is suspended" }, { status: 409 });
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
    return NextResponse.json({ error: "Failed to decide promotion request" }, { status: 500 });
  }
}
