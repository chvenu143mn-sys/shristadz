import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/session";

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const user = await getCurrentUser();

    let suggestions = supabase
      .from("User")
      .select(`id, username, name, image, isVerified, followerCount, videoCount,
        creatorProfile:CreatorProfile(displayName, tagline, categoryId)`)
      .neq("creatorProfile", null)
      .order("followerCount", { ascending: false })
      .limit(12);

    if (user) {
      const { data: follows } = await supabase
        .from("Follow")
        .select("followingId")
        .eq("followerId", user.id);
      const followedIds = follows?.map((f) => f.followingId) ?? [];
      if (followedIds.length > 0) suggestions = suggestions.not("id", "in", followedIds);
    }

    const { data, error } = await suggestions;
    if (error) {
      console.error("Suggestions error:", error);
      return NextResponse.json({ error: "Failed to fetch suggestions" }, { status: 500 });
    }
    return NextResponse.json({ creators: data ?? [] });
  } catch (err) {
    console.error("Suggestions API error:", err);
    return NextResponse.json({ error: "Failed to fetch suggestions" }, { status: 500 });
  }
}