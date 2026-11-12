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
    const { data, error } = await (admin.from("cms_content" as any) as any).delete().eq("id", id).select("id, key").single();
    if (error) {
      return adminError(request, "Entry not found", 404);
    }

    await logAdminAction({
      action: "DELETE_CMS_CONTENT",
      resourceType: "cms_content",
      resourceId: id,
      before: { key: data.key },
      request,
    });

    return NextResponse.json({ ok: true });
  } catch {
    return adminError(request, "Failed to delete content entry", 500);
  }
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const { id } = await params;
    const body = await request.json().catch(() => null);
    const summary = typeof body?.summary === "string" ? body.summary.trim().slice(0, 200) : null;

    const admin = createAdminClient();
    const { data, error } = await (admin.rpc as any)("publish_cms_content", {
      p_content_id: id,
      p_editor_id: auth.user.id,
      p_change_summary: summary,
    });
    if (error) {
      return adminError(request, String(error.message ?? "Publish failed"), 400);
    }
    return NextResponse.json(data ?? { ok: true });
  } catch {
    return adminError(request, "Failed to publish content", 500);
  }
}
