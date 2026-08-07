import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const supabase = await createClient();
  const { id } = await params;

  const { data, error } = await supabase.rpc("get_followers", {
    p_user_id: id,
    p_limit: 50,
  });
  if (error) {
    console.error("Followers list error:", error);
    return NextResponse.json({ error: "Failed to load followers" }, { status: 500 });
  }

  return NextResponse.json({ users: data ?? [] });
}
