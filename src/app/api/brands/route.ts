import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { USER_BRAND_SELECT } from "@/lib/feed-select";

export async function GET(request: NextRequest) {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("User")
    .select(USER_BRAND_SELECT)
    .not("brandProfile", "is", null)
    .order("followerCount", { ascending: false })
    .limit(50);
  if (error) {
    console.error("Brands error:", error);
    return NextResponse.json({ error: "Failed to load brands" }, { status: 500 });
  }
  return NextResponse.json({ brands: data ?? [] });
}
