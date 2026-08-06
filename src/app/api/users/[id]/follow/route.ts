import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireAuth } from "@/lib/session";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const supabase = await createClient();
    const { id: targetUserId } = await params;

    if (user.id === targetUserId) {
      return NextResponse.json({ error: "Cannot follow yourself" }, { status: 400 });
    }

    const { data, error } = await supabase.rpc("toggle_follow", {
      p_target_user_id: targetUserId,
    });

    if (error) {
      const msg = error.message;
      if (msg.toLowerCase().includes("unauthorized")) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      if (msg.toLowerCase().includes("cannot follow yourself")) {
        return NextResponse.json({ error: "Cannot follow yourself" }, { status: 400 });
      }
      throw error;
    }

    return NextResponse.json({ following: data?.following ?? false });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("Follow API error:", error);
    return NextResponse.json({ error: "Failed to toggle follow" }, { status: 500 });
  }
}