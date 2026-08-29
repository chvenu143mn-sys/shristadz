import { NextRequest, NextResponse } from "next/server";
import { logAdminAction } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminOrResponse } from "@/lib/session";

const EARNING_STATUSES = new Set(["PENDING", "CONFIRMED", "PAID", "REVERSED"]);
const EARNING_EVENT_TYPES = new Set(["store_click", "product_open", "bonus", "payout"]);

const ALLOWED_TRANSITIONS: Record<string, Set<string>> = {
  PENDING: new Set(["CONFIRMED", "REVERSED"]),
  CONFIRMED: new Set(["PAID", "REVERSED"]),
  PAID: new Set([]),
  REVERSED: new Set([]),
};

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminOrResponse(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");
    const eventType = searchParams.get("event_type");
    const pageParam = parseInt(searchParams.get("page") ?? "1", 10);
    const limitParam = parseInt(searchParams.get("limit") ?? "50", 10);
    const page = Number.isFinite(pageParam) && pageParam > 0 ? pageParam : 1;
    const limit = Number.isFinite(limitParam) ? Math.min(Math.max(limitParam, 1), 100) : 50;
    const offset = (page - 1) * limit;

    let query = admin
      .from("creator_earnings")
      .select("id, creator_id, video_id, product_link_id, event_type, amount_paise, status, meta, created_at", { count: "exact" })
      .order("created_at", { ascending: false })
      .range(offset, offset + limit - 1);

    if (status && status !== "all") {
      const upper = status.toUpperCase();
      if (!EARNING_STATUSES.has(upper)) {
        return NextResponse.json({ error: "Invalid status filter" }, { status: 400 });
      }
      query = query.eq("status", upper);
    }

    if (eventType && eventType !== "all") {
      if (!EARNING_EVENT_TYPES.has(eventType)) {
        return NextResponse.json({ error: "Invalid event_type filter" }, { status: 400 });
      }
      query = query.eq("event_type", eventType);
    }

    const { data, error, count } = await query;
    if (error) throw error;

    const creatorIds = [...new Set((data ?? []).map((r: any) => r.creator_id).filter(Boolean))];
    let creatorMap: Record<string, { id: string; name: string | null; username: string; image: string | null; isVerified: boolean }> = {};
    if (creatorIds.length > 0) {
      const { data: users, error: userError } = await admin
        .from("User")
        .select("id, name, username, image, isVerified")
        .in("id", creatorIds);
      if (userError) throw userError;
      for (const u of users ?? []) {
        creatorMap[u.id] = u as any;
      }
    }

    const earnings = (data ?? []).map((e: any) => {
      const creator = creatorMap[e.creator_id];
      return {
        id: String(e.id),
        creatorId: e.creator_id,
        creator: creator
          ? {
              id: creator.id,
              name: creator.name ?? creator.username,
              username: creator.username,
              image: creator.image,
              isVerified: creator.isVerified ?? false,
            }
          : {
              id: e.creator_id,
              name: e.creator_id,
              username: "",
              image: null,
              isVerified: false,
            },
        videoId: e.video_id,
        productLinkId: e.product_link_id,
        eventType: e.event_type,
        amountPaise: e.amount_paise,
        amount: `₹${(Number(e.amount_paise ?? 0) / 100).toFixed(2)}`,
        status: String(e.status).toLowerCase(),
        rawStatus: e.status,
        createdAt: e.created_at ? new Date(e.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "",
        rawCreatedAt: e.created_at,
        meta: e.meta ?? {},
      };
    });

    return NextResponse.json({
      earnings,
      total: count ?? 0,
      page,
      limit,
      totalPages: Math.ceil((count ?? 0) / limit),
    });
  } catch (error) {
    console.error("Admin earnings GET error:", error);
    return NextResponse.json({ error: "Failed to fetch earnings" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireAdminOrResponse(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const body = await request.json().catch(() => ({}));
    const { id, status } = body as { id?: string | number; status?: string };
    if (id === undefined || id === null || String(id).trim() === "") {
      return NextResponse.json({ error: "id is required" }, { status: 400 });
    }
    if (!status || typeof status !== "string") {
      return NextResponse.json({ error: "status is required" }, { status: 400 });
    }
    const nextStatus = status.toUpperCase();
    if (!EARNING_STATUSES.has(nextStatus)) {
      return NextResponse.json({ error: "Invalid status. Allowed: PENDING, CONFIRMED, PAID, REVERSED" }, { status: 400 });
    }

    const { data: existing, error: fetchError } = await admin
      .from("creator_earnings")
      .select("id, status, creator_id, amount_paise, event_type")
      .eq("id", id)
      .maybeSingle();
    if (fetchError) throw fetchError;
    if (!existing) {
      return NextResponse.json({ error: "Earning not found" }, { status: 404 });
    }

    const current = String(existing.status).toUpperCase();
    if (current === nextStatus) {
      return NextResponse.json({ error: `Already ${current}` }, { status: 400 });
    }

    const allowed = ALLOWED_TRANSITIONS[current];
    if (!allowed || !allowed.has(nextStatus)) {
      return NextResponse.json(
        { error: `Invalid transition: ${current} → ${nextStatus}. Allowed: ${allowed ? [...allowed].join(", ") || "none" : "none"}` },
        { status: 400 }
      );
    }

    const { error: updateError } = await admin.from("creator_earnings").update({ status: nextStatus }).eq("id", id);
    if (updateError) throw updateError;

    await logAdminAction({
      action: "earnings.status.update",
      resourceType: "creator_earnings",
      resourceId: String(id),
      before: { status: current },
      after: { status: nextStatus },
      request,
    });

    return NextResponse.json({ ok: true, id: String(id), status: nextStatus });
  } catch (error) {
    console.error("Admin earnings POST error:", error);
    return NextResponse.json({ error: "Failed to update earning" }, { status: 500 });
  }
}

export const PATCH = POST;
