import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { clampLimit, sanitizeFilter } from "@/lib/validate";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const q = sanitizeFilter((searchParams.get("q") ?? "").trim());
  const limit = clampLimit(searchParams.get("limit"));
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("get_creators_data", {
    p_q: q || null,
    p_limit: limit,
  });
  if (error) {
    console.error("Creators error:", error);
    return NextResponse.json({ error: "Failed to load creators" }, { status: 500 });
  }
  return NextResponse.json({ creators: data ?? [] });
}
