import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { sharedCacheHeaders } from "@/lib/http";

export async function GET() {
  const supabase = await createClient();
  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

  const { data, error } = await supabase
    .from("Video")
    .select("id, title, thumbnailUrl, viewCount, likeCount, createdAt")
    .eq("status", "PUBLISHED")
    .gte("createdAt", since)
    .order("viewCount", { ascending: false })
    .limit(10);

  if (error) {
    console.error("weekly", error);
    return NextResponse.json({ videos: [] }, { headers: sharedCacheHeaders({ ttlSeconds: 300, swrSeconds: 600 }) });
  }

  const weekId = `${new Date().getFullYear()}-W${Math.ceil((new Date().getDate() + new Date(new Date().getFullYear(), 0, 1).getDay()) / 7)}`;

  return NextResponse.json(
    { weekId, theme: "Before you buy this week", videos: data ?? [] },
    { headers: sharedCacheHeaders({ ttlSeconds: 300, swrSeconds: 600 }) }
  );
}
