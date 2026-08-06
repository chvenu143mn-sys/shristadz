import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { USER_CREATOR_SELECT } from "@/lib/feed-select";
import { clampLimit, sanitizeFilter } from "@/lib/validate";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const q = sanitizeFilter((searchParams.get("q") ?? "").trim());
  const limit = clampLimit(searchParams.get("limit"));
  const supabase = await createClient();

  let query = supabase
    .from("User")
    .select(USER_CREATOR_SELECT)
    .not("creatorProfile", "is", null)
    .order("followerCount", { ascending: false })
    .limit(limit);
  if (q) query = query.or(`username.ilike.*${q}*,name.ilike.*${q}*,creatorProfile.displayName.ilike.*${q}*`);

  const { data, error } = await query;
  if (error) {
    console.error("Creators error:", error);
    return NextResponse.json({ error: "Failed to load creators" }, { status: 500 });
  }
  return NextResponse.json({ creators: data ?? [] });
}
