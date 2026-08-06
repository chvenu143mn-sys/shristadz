import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") ?? "").trim().slice(0, 100);
  const supabase = await createClient();

  let query = supabase
    .from("ProductLink")
    .select(`id, title, url, price, imageUrl, isAffiliate,
      video:Video!ProductLink_videoId_fkey(id, title, thumbnailUrl,
        creator:User!Video_creatorId_fkey(id, username, name, image, creatorProfile:CreatorProfile(displayName)))`)
    .order("createdAt", { ascending: false })
    .limit(50);
  if (q) query = query.ilike("title", `%${q}%`);

  const { data, error } = await query;
  if (error) {
    console.error("Products error:", error);
    return NextResponse.json({ error: "Failed to load products" }, { status: 500 });
  }
  return NextResponse.json({ products: data ?? [] });
}