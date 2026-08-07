import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") ?? "").trim().slice(0, 100);
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("get_products_data", {
    p_q: q || null,
    p_limit: 50,
  });
  if (error) {
    console.error("Products error:", error);
    return NextResponse.json({ error: "Failed to load products" }, { status: 500 });
  }
  return NextResponse.json({ products: data ?? [] });
}
