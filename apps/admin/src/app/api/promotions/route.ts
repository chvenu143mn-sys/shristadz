import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { logAdminAction } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";

const REASON_RE = /^[\s\S]{3,500}$/;

const SELECT =
  "id, targetUserId, requestedBy, reason, status, decidedBy, decisionNote, decidedAt, createdAt, " +
  "target:User!adminpromotionrequest_targetuserid_fkey(name, username), " +
  "requester:User!adminpromotionrequest_requestedby_fkey(name, username)";

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");

    let query = admin.from("AdminPromotionRequest").select(SELECT);
    if (status && status.toUpperCase() !== "ALL") {
      query = query.eq("status", status.toUpperCase());
    }
    const { data, error } = await query.order("createdAt", { ascending: false }).limit(200);
    if (error) throw error;

    const requests = (data ?? []).map((r: any) => ({
      id: r.id,
      targetUserId: r.targetUserId,
      requestedBy: r.requestedBy,
      reason: r.reason,
      status: r.status,
      decidedBy: r.decidedBy,
      decisionNote: r.decisionNote,
      decidedAt: r.decidedAt,
      createdAt: r.createdAt,
      target: r.target ?? null,
      requester: r.requester ?? null,
    }));

    return NextResponse.json({ requests, currentAdminId: auth.user.id });
  } catch (error) {
    console.error("Admin promotions API error:", error);
    return adminError(request, "Failed to fetch promotions", 500);
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();

    const body = await request.json();
    const targetUserId = body?.targetUserId;
    const reason = body?.reason;
    if (typeof targetUserId !== "string" || !targetUserId) {
      return adminError(request, "targetUserId is required", 400);
    }
    if (typeof reason !== "string" || !REASON_RE.test(reason.trim())) {
      return adminError(request, "Reason must be 3-500 characters", 400);
    }
    if (targetUserId === auth.user.id) {
      return adminError(request, "Cannot request promotion for yourself", 400);
    }

    const { data: target, error: targetErr } = await admin
      .from("User")
      .select("id, role, isAdmin")
      .eq("id", targetUserId)
      .maybeSingle();
    if (targetErr) throw targetErr;
    if (!target) return adminError(request, "User not found", 404);
    if (target.role === "ADMIN" || target.isAdmin) {
      return adminError(request, "User is already an admin", 400);
    }
    if (target.role === "SUSPENDED") {
      return adminError(request, "User is suspended", 400);
    }

    const { data: inserted, error: insertErr } = await admin
      .from("AdminPromotionRequest")
      .insert({ targetUserId, requestedBy: auth.user.id, reason: reason.trim() })
      .select("id")
      .maybeSingle();
    if (insertErr) {
      // 23505 = partial unique index (duplicate PENDING for this target)
      if (insertErr.code === "23505") {
        return adminError(request, "A pending promotion request already exists for this user", 400);
      }
      throw insertErr;
    }

    await logAdminAction({
      action: "promotion.request",
      resourceType: "AdminPromotionRequest",
      resourceId: inserted?.id,
      after: { targetUserId, reason: reason.trim() },
      request,
    });

    return NextResponse.json({ ok: true, id: inserted?.id });
  } catch (error) {
    console.error("Admin promotion create error:", error);
    return adminError(request, "Failed to create promotion request", 500);
  }
}