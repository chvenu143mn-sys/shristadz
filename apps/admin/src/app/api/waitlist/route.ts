import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminOrResponse } from "@/lib/session";

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminOrResponse(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q")?.trim() ?? searchParams.get("search")?.trim() ?? "";
    const pageParam = parseInt(searchParams.get("page") ?? "1", 10);
    const limitParam = parseInt(searchParams.get("limit") ?? "50", 10);
    const page = Number.isFinite(pageParam) && pageParam > 0 ? pageParam : 1;
    const limit = Number.isFinite(limitParam) ? Math.min(Math.max(limitParam, 1), 100) : 50;
    const offset = (page - 1) * limit;

    const sourceParam = searchParams.get("source")?.trim();
    const variantParam = searchParams.get("variant")?.trim();

    let query = admin
      .from("waitlist")
      .select("id, email, source, variant, follow_up_answer, created_at", { count: "exact" })
      .order("created_at", { ascending: false })
      .range(offset, offset + limit - 1);

    if (q) {
      const escaped = q.replace(/[%_\\]/g, "\\$&").replace(/,/g, "");
      query = query.or(`email.ilike.%${escaped}%,source.ilike.%${escaped}%,variant.ilike.%${escaped}%`);
    }

    if (sourceParam && sourceParam !== "all") {
      query = query.eq("source", sourceParam);
    }
    if (variantParam && variantParam !== "all") {
      query = query.eq("variant", variantParam);
    }

    const { data, error, count } = await query;
    if (error) throw error;

    const rows = (data ?? []).map((r: any) => ({
      id: String(r.id),
      email: r.email,
      source: r.source ?? null,
      variant: r.variant ?? null,
      follow_up_answer: r.follow_up_answer ?? null,
      followUpAnswer: r.follow_up_answer ?? null,
      created_at: r.created_at,
      createdAt: r.created_at,
      createdAtLabel: r.created_at
        ? new Date(r.created_at).toLocaleDateString("en-IN", {
            day: "numeric",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          })
        : "",
    }));

    return NextResponse.json({
      waitlist: rows,
      total: count ?? rows.length,
      page,
      limit,
      totalPages: Math.ceil((count ?? 0) / limit),
    });
  } catch (error) {
    console.error("Admin waitlist API error:", error);
    return NextResponse.json({ error: "Failed to fetch waitlist" }, { status: 500 });
  }
}
