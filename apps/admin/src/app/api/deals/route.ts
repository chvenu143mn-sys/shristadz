import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { logAdminAction } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";
import { DEAL_STATUSES, clampInt, clampLimit, isInSet, isAllowedProductUrl, normalizeText } from "@/lib/validate";

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    await admin.rpc("expire_deals");

    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");
    const q = searchParams.get("q");
    const pageParam = searchParams.get("page");
    const limitParam = searchParams.get("limit");
    // Pagination kicks in only when a caller sends page/limit (the admin deals
    // page always does). Without them the legacy single-page behavior is
    // preserved exactly: limit 100, no range.
    const hasPageControls = pageParam !== null || limitParam !== null;
    const page = clampInt(pageParam, 1);
    const pageSize = clampLimit(limitParam, 100, 100);
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    let query = admin
      .from("Deal")
      .select(`
        id, title, status, "discountPercent", "endsAt", "createdAt", "tapCount",
        "brandId", brand:User!Deal_brandId_fkey(name, username)
      `, { count: "exact" })
      .order("createdAt", { ascending: false });
    query = hasPageControls ? query.range(from, to) : query.limit(100);
    if (status && status !== "all") query = query.eq("status", status.toUpperCase());
    if (q) {
      const safe = q.toLowerCase().replace(/[%_\\]/g, "\\$&").replace(/[,"()]/g, "").slice(0, 100);
      if (!safe) return NextResponse.json({ deals: [], total: 0 });
      const branches = [`title.ilike.%${safe}%`];
      const { data: brands, error: brandErr } = await admin
        .from("User")
        .select("id")
        .or(`name.ilike.%${safe}%,username.ilike.%${safe}%`)
        .limit(50);
      if (brandErr) throw brandErr;
      const brandIds = (brands ?? []).map((b: { id: string }) => b.id).filter(Boolean);
      if (brandIds.length) branches.push(`brandId.in.(${brandIds.join(",")})`);
      query = query.or(branches.join(","));
    }

    const { data, error, count } = await query;
    if (error) throw error;

    const rows = (data ?? []).map((d: any) => {
      const brand = Array.isArray(d.brand) ? d.brand[0] : d.brand;
      return {
        id: d.id,
        title: d.title,
        brand: brand?.name || brand?.username || " - ",
        brandId: d.brandId,
        discount: d.discountPercent ?? null,
        status: d.status,
        endsAt: d.endsAt,
        createdAt: d.createdAt,
        tapCount: d.tapCount ?? 0,
      };
    });

    return NextResponse.json({
      deals: rows,
      total: count ?? rows.length,
      page,
      pageSize,
      hasMore: typeof count === "number" ? from + rows.length < count : false,
    });
  } catch (error) {
    console.error("Admin deals API error:", error);
    return adminError(request, "Failed to fetch deals", 500);
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const body = await request.json().catch(() => ({}));
    const title = typeof body.title === "string" ? normalizeText(body.title) : "";
    const brandId = typeof body.brandId === "string" ? body.brandId : "";
    const url = typeof body.url === "string" ? body.url : "";

    if (title.length < 3 || title.length > 80) {
      return adminError(request, "Title must be 3-80 characters", 400);
    }
    if (!brandId) return adminError(request, "brandId is required", 400);
    if (!isAllowedProductUrl(url)) {
      return adminError(request, "Deal url must be an approved store link", 400);
    }

    const status = typeof body.status === "string" && isInSet(body.status, DEAL_STATUSES)
      ? body.status.toUpperCase()
      : "ACTIVE";

    const { data, error } = await admin
      .from("Deal")
      .insert({
        title,
        url,
        description: typeof body.description === "string" ? body.description.slice(0, 500) : null,
        imageUrl: typeof body.imageUrl === "string" && /^https:\/\//.test(body.imageUrl) ? body.imageUrl : null,
        mrp: Number.isFinite(Number(body.mrp)) && body.mrp !== null && body.mrp !== "" ? Number(body.mrp) : null,
        salePrice: Number.isFinite(Number(body.salePrice)) && body.salePrice !== null && body.salePrice !== "" ? Number(body.salePrice) : null,
        couponCode: typeof body.couponCode === "string" ? body.couponCode.slice(0, 32) : null,
        "categoryId": typeof body.categoryId === "string" ? body.categoryId : null,
        "endsAt": typeof body.endsAt === "string" ? body.endsAt : null,
        status,
        "brandId": brandId,
        "createdBy": "admin",
      })
      .select("id")
      .single();

    if (error) throw error;

    await logAdminAction({
      action: "deal.create",
      resourceType: "Deal",
      resourceId: data.id,
      after: { title, status, brandId },
      request,
    });

    return NextResponse.json({ ok: true, id: data.id });
  } catch (error) {
    console.error("Admin deal create error:", error);
    return adminError(request, "Failed to create deal", 500);
  }
}
