import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { logAdminAction } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";
import type { Database } from "@/types/database.types";

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdminWithRateLimit(request);
  if ("error" in auth) return auth.error;
  const { id } = await params;
  const body = await request.json().catch(() => null);
  const admin = createAdminClient();
  const patch: Database["public"]["Tables"]["CmsPage"]["Update"] = {};
  if (typeof body?.title === "string") patch.title = body.title.trim().slice(0, 120);
  if (typeof body?.slug === "string") patch.slug = body.slug.trim().toLowerCase().slice(0, 80);
  if (typeof body?.content === "string") patch.content = body.content.slice(0, 50000);
  if (typeof body?.isPublished === "boolean") patch.isPublished = body.isPublished;
  if (Object.keys(patch).length === 0) return adminError(request, "no changes", 400);
  const { data: before } = await admin.from("CmsPage").select("slug, title, content, isPublished").eq("id", id).maybeSingle();
  const { data, error } = await admin.from("CmsPage").update(patch).eq("id", id).select("id, slug, title, content, isPublished, updatedAt").single();
  if (error) {
    console.error("[admin-cms] update failed:", error);
    return adminError(request, "Request failed", 500);
  }
  await logAdminAction({
    action: "cms.update",
    resourceType: "CmsPage",
    resourceId: id,
    before: before ?? null,
    after: patch,
    request,
  });
  return NextResponse.json({ page: data });
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdminWithRateLimit(request);
  if ("error" in auth) return auth.error;
  const { id } = await params;
  const admin = createAdminClient();
  const { data: before } = await admin.from("CmsPage").select("slug, title").eq("id", id).maybeSingle();
  const { error } = await admin.from("CmsPage").delete().eq("id", id);
  if (error) {
    console.error("[admin-cms] delete failed:", error);
    return adminError(request, "Request failed", 500);
  }
  await logAdminAction({
    action: "cms.delete",
    resourceType: "CmsPage",
    resourceId: id,
    before: before ?? null,
    request,
  });
  return NextResponse.json({ ok: true });
}
