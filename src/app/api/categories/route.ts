import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  try {
    const supabase = await createClient();
    const { data: categories, error } = await supabase
      .from("Category")
      .select("id, name, slug, icon, videos:Video(count)")
      .order("name", { ascending: true });

    if (error) throw error;

    return NextResponse.json({
      categories: (categories ?? []).map((c) => ({
        id: c.id,
        name: c.name,
        slug: c.slug,
        icon: c.icon,
        videoCount: Array.isArray(c.videos) ? c.videos[0]?.count ?? 0 : 0,
      })),
    });
  } catch (error) {
    console.error("Categories API error:", error);
    return NextResponse.json({ error: "Failed to fetch categories" }, { status: 500 });
  }
}