import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { clampLimit } from "@/lib/validate";

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { searchParams } = new URL(request.url);
    const q = (searchParams.get("q") || "").slice(0, 100);
    const type = searchParams.get("type") || "all";
    const categoryId = searchParams.get("categoryId");
    const limit = clampLimit(searchParams.get("limit"));

    const { data, error } = await supabase.rpc("search_all", {
      p_query: q,
      p_type: type,
      p_category_id: categoryId,
      p_limit: limit,
    });

    if (error) throw error;

    return NextResponse.json(data ?? {});
  } catch (error) {
    console.error("Search API error:", error);
    return NextResponse.json({ error: "Search failed" }, { status: 500 });
  }
}