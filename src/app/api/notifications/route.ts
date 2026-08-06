import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireAuth } from "@/lib/session";
import { clampLimit } from "@/lib/validate";

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();
    const supabase = await createClient();
    const { searchParams } = new URL(request.url);
    const cursor = searchParams.get("cursor");
    const limit = clampLimit(searchParams.get("limit"));

    let query = supabase
      .from("Notification")
      .select("id, type, title, body, isRead, createdAt")
      .eq("userId", user.id)
      .order("createdAt", { ascending: false })
      .limit(limit + 1);

    if (cursor) query = query.lt("createdAt", cursor);

    const { data: notifications, error } = await query;
    if (error) throw error;

    let nextCursor: string | undefined;
    if ((notifications?.length ?? 0) > limit) {
      const next = notifications!.pop();
      nextCursor = next!.id;
    }

    return NextResponse.json({ notifications: notifications ?? [], nextCursor });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("Notifications API error:", error);
    return NextResponse.json({ error: "Failed to fetch notifications" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const user = await requireAuth();
    const supabase = await createClient();
    const body = await request.json().catch(() => null);
    const rawIds = body?.notificationIds;

    if (!Array.isArray(rawIds) || rawIds.length === 0 || rawIds.length > 50) {
      return NextResponse.json({ error: "notificationIds required" }, { status: 400 });
    }
    const notificationIds = rawIds.filter((id): id is string => typeof id === "string" && id.length > 0 && id.length <= 64);

    if (notificationIds.length === 0) {
      return NextResponse.json({ error: "notificationIds required" }, { status: 400 });
    }

    const { error } = await supabase
      .from("Notification")
      .update({ isRead: true })
      .eq("userId", user.id)
      .in("id", notificationIds);

    if (error) throw error;

    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("Notifications PATCH error:", error);
    return NextResponse.json({ error: "Failed to mark notifications read" }, { status: 500 });
  }
}