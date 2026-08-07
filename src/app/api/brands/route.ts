import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("get_brands_data", { p_limit: 50 });
  if (error) {
    console.error("Brands error:", error);
    return NextResponse.json({ error: "Failed to load brands" }, { status: 500 });
  }
  return NextResponse.json({ brands: data ?? [] });
}
