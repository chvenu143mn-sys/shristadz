import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/session";

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const user = await getCurrentUser();

    let excludeIds: string[] | null = null;
    if (user) {
      const { data: follows } = await supabase
        .from("Follow")
        .select("followingId")
        .eq("followerId", user.id);
      excludeIds = follows?.map((f) => f.followingId) ?? null;
    }

    const { data, error } = await supabase.rpc("get_suggestions_data", {
      p_exclude_ids: excludeIds,
      p_limit: 12,
    });
    if (error) throw error;

    return NextResponse.json({ creators: data ?? [] });
  } catch (err) {
    console.error("Suggestions API error:", err);
    return NextResponse.json({ error: "Failed to fetch suggestions" }, { status: 500 });
  }
}
