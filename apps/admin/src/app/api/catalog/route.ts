import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";
import { clampInt, clampLimit, escapeIlike } from "@/lib/validate";

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { searchParams } = new URL(request.url);
    const q = (searchParams.get("q") ?? searchParams.get("search") ?? "").trim();
    const page = clampInt(searchParams.get("page"), 1);
    const limit = clampLimit(searchParams.get("limit"), 100, 50);
    const offset = (page - 1) * limit;

    let query = admin
      .from("Product")
      .select("id, urlHash, canonicalUrl, title, imageUrl, priceMin, priceMax, storeName, categoryId, videoCount, clickCount, createdAt, updatedAt", {
        count: "exact",
      })
      .order("videoCount", { ascending: false })
      .order("createdAt", { ascending: false })
      .range(offset, offset + limit - 1);

    if (q) {
      const escaped = escapeIlike(q);
      query = query.or(`title.ilike.%${escaped}%,canonicalUrl.ilike.%${escaped}%,storeName.ilike.%${escaped}%`);
    }

    const { data, count, error } = await query;
    if (error) {
      const msg = String((error as any).message ?? "");
      const code = (error as any).code;
      if (code === "42P01" || msg.includes("does not exist")) {
        return NextResponse.json({ products: [], total: 0, page, limit, totalPages: 0 });
      }
      throw error;
    }

    const productIds = (data ?? []).map((p: any) => p.id).filter(Boolean);
    let dupeMap: Record<string, { total: number; dupes: number }> = {};
    let categoryMap: Record<string, string> = {};
    if (productIds.length > 0) {
      const [linkRes, catRes] = await Promise.all([
        admin.from("ProductLink").select("productId, isDupeOf").in("productId", productIds).limit(5000),
        admin.from("Category").select("id, name").limit(200),
      ]);
      if (!linkRes.error && linkRes.data) {
        for (const l of linkRes.data as any[]) {
          const pid = l.productId;
          if (!pid) continue;
          if (!dupeMap[pid]) dupeMap[pid] = { total: 0, dupes: 0 };
          dupeMap[pid].total += 1;
          if (l.isDupeOf) dupeMap[pid].dupes += 1;
        }
      }
      if (!catRes.error && catRes.data) {
        for (const c of catRes.data as any[]) {
          categoryMap[c.id] = c.name;
        }
      } else {
        const ids = [...new Set((data ?? []).map((p: any) => p.categoryId).filter(Boolean))];
        if (ids.length > 0) {
          const { data: cats } = await admin.from("Category").select("id, name").in("id", ids);
          for (const c of (cats as any[]) ?? []) categoryMap[c.id] = c.name;
        }
      }
    }

    const products = (data ?? []).map((p: any) => {
      const dup = dupeMap[p.id];
      return {
        id: p.id,
        urlHash: p.urlHash,
        canonicalUrl: p.canonicalUrl,
        title: p.title,
        imageUrl: p.imageUrl ?? null,
        priceMin: p.priceMin ?? null,
        priceMax: p.priceMax ?? null,
        priceLabel:
          p.priceMin != null && p.priceMax != null
            ? p.priceMin === p.priceMax
              ? `₹${Number(p.priceMin).toFixed(0)}`
              : `₹${Number(p.priceMin).toFixed(0)} – ₹${Number(p.priceMax).toFixed(0)}`
            : p.priceMin != null
              ? `₹${Number(p.priceMin).toFixed(0)}`
              : " - ",
        storeName: p.storeName ?? " - ",
        categoryId: p.categoryId ?? null,
        category: p.categoryId ? categoryMap[p.categoryId] ?? p.categoryId.slice(0, 8) : " - ",
        videoCount: p.videoCount ?? 0,
        clickCount: p.clickCount ?? 0,
        linkCount: dup?.total ?? p.videoCount ?? 0,
        dupeCount: dup?.dupes ?? 0,
        isDeduped: dup ? dup.dupes > 0 : false,
        createdAt: p.createdAt,
        createdAtLabel: p.createdAt
          ? new Date(p.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
          : "",
        updatedAt: p.updatedAt,
      };
    });

    return NextResponse.json({
      products,
      total: count ?? products.length,
      page,
      limit,
      totalPages: Math.ceil((count ?? 0) / limit),
    });
  } catch (error) {
    console.error("Admin catalog API error:", error);
    return adminError(request, "Failed to fetch catalog", 500);
  }
}
