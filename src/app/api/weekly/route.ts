import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { noStoreHeaders, sharedCacheHeaders } from "@/lib/http";

// get_weekly_trending_videos filters by auth.uid() (blocked users, followers-only
// audiences, private accounts), so a signed-in list is viewer-specific and must
// never enter the shared CDN cache. Only the anonymous list is shareable.
// The CDN does not vary on Cookie, so a warm anonymous entry can still be served
// to a signed-in viewer; that is acceptable only because the anonymous branch
// holds nothing viewer-specific. Never personalize the shared branch.
export async function GET() {
  const supabase = await createClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  const headers = session
    ? noStoreHeaders()
    : sharedCacheHeaders({ ttlSeconds: 300, swrSeconds: 600 });

  const { data, error } = await supabase.rpc("get_weekly_trending_videos");
  if (error) {
    console.error("weekly", error);
    return NextResponse.json({ videos: [] }, { headers });
  }

  const videos = (data as { videos?: unknown[] } | null)?.videos ?? [];
  const weekId = `${new Date().getFullYear()}-W${Math.ceil((new Date().getDate() + new Date(new Date().getFullYear(), 0, 1).getDay()) / 7)}`;

  return NextResponse.json({ weekId, theme: "Before you buy this week", videos }, { headers });
}
