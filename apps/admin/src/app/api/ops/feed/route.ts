import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();

    const [
      { count: pending },
      { count: published },
      { count: flagged },
      { count: removed },
      { count: deleted },
      { count: categories },
      { data: recentFlagged },
    ] = await Promise.all([
      admin.from("Video").select("id", { count: "exact", head: true }).eq("status", "PENDING"),
      admin.from("Video").select("id", { count: "exact", head: true }).eq("status", "PUBLISHED"),
      admin.from("Video").select("id", { count: "exact", head: true }).eq("status", "FLAGGED"),
      admin.from("Video").select("id", { count: "exact", head: true }).eq("status", "REMOVED"),
      admin.from("Video").select("id", { count: "exact", head: true }).eq("status", "DELETED"),
      admin.from("Category").select("id", { count: "exact", head: true }),
      admin
        .from("Video")
        .select("id, title, status, createdAt")
        .eq("status", "FLAGGED")
        .order("createdAt", { ascending: false })
        .limit(10),
    ]);

    return NextResponse.json({
      status: {
        pending: pending ?? 0,
        published: published ?? 0,
        flagged: flagged ?? 0,
        removed: removed ?? 0,
        deleted: deleted ?? 0,
      },
      categories: categories ?? 0,
      recentFlagged: (recentFlagged ?? []).map((v: any) => ({
        id: v.id,
        title: v.title ?? "Untitled",
        createdAt: v.createdAt,
      })),
    });
  } catch (error) {
    console.error("Admin feed ops API error:", error);
    return adminError(request, "Failed to fetch feed data", 500);
  }
}
