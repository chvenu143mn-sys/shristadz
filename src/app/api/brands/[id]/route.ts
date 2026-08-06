import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { VIDEO_SELECT } from "@/lib/feed-select";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const supabase = await createClient();
  const { id } = await params;

  const { data: brand, error } = await supabase
    .from("User")
    .select(`id, username, name, image, bio, isVerified, followerCount, followingCount, videoCount, createdAt,
      brandProfile:BrandProfile(brandName, description, logo, website, categoryId)`)
    .eq("id", id)
    .maybeSingle();
  if (error) {
    console.error("Brand detail error:", error);
    return NextResponse.json({ error: "Failed to load brand" }, { status: 500 });
  }
  if (!brand) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const { data: videos } = await supabase
    .from("Video")
    .select(VIDEO_SELECT)
    .eq("creatorId", id)
    .eq("status", "PUBLISHED")
    .order("createdAt", { ascending: false })
    .limit(50);

  const seen = new Set<string>();
  const products = (videos ?? [])
    .flatMap((v: any) => v.products ?? [])
    .filter((p: any) => (seen.has(p.id) ? false : (seen.add(p.id), true)));

  return NextResponse.json({ brand, videos: videos ?? [], products });
}