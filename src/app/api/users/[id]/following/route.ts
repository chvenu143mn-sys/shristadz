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
    .select(`createdAt, following:User!Follow_followingId_fkey(id, username, name, image, isVerified, followerCount)`)
    .eq("followerId", id)
    .order("createdAt", { ascending: false })
    .limit(50);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ users: (data ?? []).map((f: any) => f.following) });
}