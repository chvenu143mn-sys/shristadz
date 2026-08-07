import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireAuth } from "@/lib/session";

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();
    const supabase = await createClient();

    const { data, error } = await supabase.rpc("get_saved_videos", {
      p_user_id: user.id,
      p_limit: 50,
    });
    if (error) {
      console.error("Saved videos error:", error);
      return NextResponse.json({ error: "Failed to fetch saved videos" }, { status: 500 });
    }

    return NextResponse.json({ videos: data ?? [] });
  } catch (err) {
    if (err instanceof Error && err.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("Saved API error:", err);
    return NextResponse.json({ error: "Failed to fetch saved videos" }, { status: 500 });
  }
}
