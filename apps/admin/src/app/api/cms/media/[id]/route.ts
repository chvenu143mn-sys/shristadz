import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";
import { logAdminAction } from "@/lib/audit";

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const { id } = await params;

    const admin = createAdminClient();
    const { data, error } = await (admin.from("cms_media" as any) as any).delete().eq("id", id).select("id, url").single();
    if (error) {
      return adminError(request, "Media not found", 404);
    }

    await logAdminAction({
      action: "DELETE_CMS_MEDIA",
      resourceType: "cms_media",
      resourceId: id,
      before: { url: data.url },
      request,
    });

    return NextResponse.json({ ok: true });
  } catch {
    return adminError(request, "Failed to delete media", 500);
  }
}
