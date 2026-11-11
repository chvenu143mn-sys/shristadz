import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";
import { clampInt, clampLimit } from "@/lib/validate";

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q")?.trim() ?? searchParams.get("search")?.trim() ?? "";
    const page = clampInt(searchParams.get("page"), 1);
    const limit = clampLimit(searchParams.get("limit"), 100, 50);
    const offset = (page - 1) * limit;

    const sourceParam = searchParams.get("source")?.trim();
    const variantParam = searchParams.get("variant")?.trim();

    // F4: full export, server-side  -  the client previously built a CSV from
    // only the page currently on screen (<=50 rows).
    if (searchParams.get("format")?.toLowerCase() === "csv") {
      let csvQuery = admin
        .from("waitlist")
        .select("id, email, source, variant, follow_up_answer, created_at")
        .order("created_at", { ascending: false });

      if (q) {
        const escaped = q.replace(/[%_\\]/g, "\\$&").replace(/,/g, "");
        csvQuery = csvQuery.or(`email.ilike.%${escaped}%,source.ilike.%${escaped}%,variant.ilike.%${escaped}%`);
      }
      if (sourceParam && sourceParam !== "all") csvQuery = csvQuery.eq("source", sourceParam);
      if (variantParam && variantParam !== "all") csvQuery = csvQuery.eq("variant", variantParam);

      const { data, error } = await csvQuery;
      if (error) throw error;

      const cell = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
      const header = ["email", "source", "variant", "follow_up_answer", "created_at"];
      const lines = (data ?? []).map((r: any) =>
        [r.email, r.source, r.variant, r.follow_up_answer, r.created_at].map(cell).join(",")
      );
      const csv = [header.join(","), ...lines].join("\n");

      return new NextResponse(csv, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="waitlist-${new Date().toISOString().slice(0, 10)}.csv"`,
        },
      });
    }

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
    return adminError(request, "Failed to fetch waitlist", 500);
  }
}
