import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminOrResponse } from "@/lib/session";

export async function GET(request: Request) {
  try {
    const auth = await requireAdminOrResponse(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { data: categories, error } = await admin.from("Category").select("id, name, slug").order("name", { ascending: true });
    if (error) throw error;

    const ids = (categories ?? []).map((c) => c.id);
    const counts: Record<string, number> = {};
    if (ids.length > 0) {
      const { data: grouped } = await admin
        .from("Video")
        .select("categoryId")
        .eq("status", "PUBLISHED")
        .in("categoryId", ids);
      for (const v of grouped ?? []) counts[v.categoryId] = (counts[v.categoryId] ?? 0) + 1;
    }

    const rows = (categories ?? []).map((c) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
      videos: counts[c.id] ?? 0,
    }));

    return NextResponse.json({ categories: rows });
  } catch (error) {
    console.error("Admin categories API error:", error);
    return NextResponse.json({ error: "Failed to fetch categories" }, { status: 500 });
  }
}
