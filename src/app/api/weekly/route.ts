import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { sharedCacheHeaders } from "@/lib/http";

export async function GET() {
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("get_weekly_trending_videos");
  if (error) {
    console.error("weekly", error);
    return NextResponse.json({ videos: [] }, { headers: sharedCacheHeaders({ ttlSeconds: 300, swrSeconds: 600 }) });
  }

  const videos = (data as { videos?: unknown[] } | null)?.videos ?? [];
  const weekId = `${new Date().getFullYear()}-W${Math.ceil((new Date().getDate() + new Date(new Date().getFullYear(), 0, 1).getDay()) / 7)}`;

  return NextResponse.json(
    { weekId, theme: "Before you buy this week", videos },
    { headers: sharedCacheHeaders({ ttlSeconds: 300, swrSeconds: 600 }) }
  );
}
