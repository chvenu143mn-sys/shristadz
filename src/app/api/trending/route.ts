import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { VIDEO_SELECT } from "@/lib/feed-select";

export async function GET() {
  const supabase = await createClient();

  const { data: videos, error } = await supabase
    .from("Video")
    .select(VIDEO_SELECT)
    .eq("status", "PUBLISHED")
    .order("likeCount", { ascending: false })
    .limit(30);
  if (error) {
    console.error("Trending videos error:", error);
    return NextResponse.json({ error: "Failed to load trending" }, { status: 500 });
  }

  const seen = new Set<string>();
  const products = (videos ?? [])
    .flatMap((v: any) => v.products ?? [])
    .filter((p: any) => (seen.has(p.id) ? false : (seen.add(p.id), true)));

  const [creatorsRes, brandsRes] = await Promise.all([
    supabase
      .from("User")
      .select(`id, username, name, image, isVerified, followerCount, videoCount,
        creatorProfile:CreatorProfile(displayName, tagline, categoryId)`)
      .not("creatorProfile", "is", null)
      .order("followerCount", { ascending: false })
      .limit(8),
    supabase
      .from("User")
      .select(`id, username, name, image, isVerified, followerCount, videoCount,
        brandProfile:BrandProfile(brandName, categoryId)`)
      .neq("brandProfile", null)
      .order("followerCount", { ascending: false })
      .limit(8),
  ]);
  if (creatorsRes.error) {
    console.error("Trending creators error:", creatorsRes.error);
    return NextResponse.json({ error: "Failed to load trending" }, { status: 500 });
  }
  if (brandsRes.error) {
    console.error("Trending brands error:", brandsRes.error);
    return NextResponse.json({ error: "Failed to load trending" }, { status: 500 });
  }

  return NextResponse.json({
    videos: videos ?? [],
    products,
    topCreators: creatorsRes.data ?? [],
    topBrands: brandsRes.data ?? [],
  });
}
