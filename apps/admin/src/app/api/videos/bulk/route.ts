import { NextRequest, NextResponse } from "next/server";
import { logAdminAction } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminOrResponse } from "@/lib/session";
import { isInSet, VIDEO_STATUSES } from "@/lib/validate";

export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireAdminOrResponse(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const body = await request.json().catch(() => ({}));
    const { ids, status } = body;

    if (!Array.isArray(ids) || ids.length === 0) {
      return NextResponse.json({ error: "ids array is required" }, { status: 400 });
    }
    if (!status || !isInSet(status, VIDEO_STATUSES)) {
      return NextResponse.json({ error: "Valid status is required" }, { status: 400 });
    }

    const nextStatus = status.toUpperCase();
    const cleanIds = ids.filter((id: unknown) => typeof id === "string").map((id: string) => id.trim()).filter(Boolean);

    if (cleanIds.length === 0) {
      return NextResponse.json({ error: "No valid ids provided" }, { status: 400 });
    }

    const { error } = await admin
      .from("Video")
      .update({ status: nextStatus })
      .in("id", cleanIds);

    if (error) throw error;

    await logAdminAction({
      action: "video.bulk_status_update",
      resourceType: "Video",
      resourceId: cleanIds.join(","),
      after: { status: nextStatus, count: cleanIds.length, adminId: auth.user.id },
      request,
    });

    return NextResponse.json({ ok: true, count: cleanIds.length });
  } catch (error) {
    console.error("Admin video bulk update error:", error);
    return NextResponse.json({ error: "Failed to update videos" }, { status: 500 });
  }
}
