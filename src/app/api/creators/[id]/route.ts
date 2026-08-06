import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { VIDEO_SELECT } from "@/lib/feed-select";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const supabase = await createClient();
  const { id } = await params;

  const { data: creator, error } = await supabase
    .from("User")
    .select(`id, username, name, image, bio, isVerified, followerCount, followingCount, videoCount, createdAt,
      creatorProfile:CreatorProfile(displayName, tagline, categoryId, socialLinks)`)
    .eq("id", id)
    .maybeSingle();
  if (error) {
    console.error("Creator detail error:", error);
    return NextResponse.json({ error: "Failed to load creator" }, { status: 500 });
  }
  if (!creator) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const { data: videos } = await supabase
    .from("Video")
    .select(VIDEO_SELECT)
    .eq("creatorId", id)
    .eq("status", "PUBLISHED")
    .order("createdAt", { ascending: false })
    .limit(50);

  return NextResponse.json({ creator, videos: videos ?? [] });
}
