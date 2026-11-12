import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const { id } = await params;
    const admin = createAdminClient();
    const { data, error } = await (admin.from("cms_versions" as any) as any)
      .select("id, previous_published, published, change_summary, editor_id, created_at")
      .eq("content_id", id)
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw error;
    return NextResponse.json({ versions: data ?? [] });
  } catch {
    return adminError(request, "Failed to load versions", 500);
  }
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const { id } = await params;
    const body = await request.json().catch(() => null);
    const versionId = typeof body?.versionId === "string" ? body.versionId : "";

    const admin = createAdminClient();
    const { data, error } = await (admin.rpc as any)("rollback_cms_content", {
      p_content_id: id,
      p_version_id: versionId,
      p_editor_id: auth.user.id,
    });
    if (error) {
      return adminError(request, String(error.message ?? "Rollback failed"), 400);
    }
    return NextResponse.json(data ?? { ok: true });
  } catch {
    return adminError(request, "Failed to roll back content", 500);
  }
}
