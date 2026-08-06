import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const supabase = await createClient();
  const { id } = await params;

  const { data, error } = await supabase
    .from("Follow")
    .select(`createdAt, follower:User!Follow_followerId_fkey(id, username, name, image, isVerified, followerCount)`)
    .eq("followingId", id)
    .order("createdAt", { ascending: false })
    .limit(50);
  if (error) {
    console.error("Followers list error:", error);
    return NextResponse.json({ error: "Failed to load followers" }, { status: 500 });
  }

  return NextResponse.json({ users: (data ?? []).map((f: any) => f.follower) });
}