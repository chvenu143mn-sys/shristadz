import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";
import { logAdminAction } from "@/lib/audit";

const SLUG_RE = /^[a-z0-9][a-z0-9/-]{0,120}$/;
const ROBOTS = ["index,follow", "noindex,nofollow", "index,nofollow", "noindex,follow"];

const SELECT = "id, slug, title, description, seo_title, seo_description, seo_og_title, seo_og_description, seo_og_image, robots, is_active, created_at, updated_at";

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const { id } = await params;
    const body = await request.json().catch(() => null);

    const patch: Record<string, unknown> = {};
    if (typeof body?.slug === "string") {
      const slug = body.slug.trim().toLowerCase();
      if (!SLUG_RE.test(slug)) return adminError(request, "Valid page slug required (lowercase letters, numbers, / -)", 400);
      patch.slug = slug;
    }
    if (typeof body?.title === "string") patch.title = body.title.trim().slice(0, 200);
    if (typeof body?.description === "string") patch.description = body.description.trim().slice(0, 500) || null;
    if (typeof body?.seo_title === "string") patch.seo_title = body.seo_title.trim().slice(0, 200) || null;
    if (typeof body?.seo_description === "string") patch.seo_description = body.seo_description.trim().slice(0, 500) || null;
    if (typeof body?.seo_og_title === "string") patch.seo_og_title = body.seo_og_title.trim().slice(0, 200) || null;
    if (typeof body?.seo_og_description === "string") patch.seo_og_description = body.seo_og_description.trim().slice(0, 500) || null;
    if (typeof body?.seo_og_image === "string") patch.seo_og_image = body.seo_og_image.trim().slice(0, 2000) || null;
    if (typeof body?.robots === "string") {
      if (!ROBOTS.includes(body.robots)) return adminError(request, "robots must be one of the allowed values", 400);
      patch.robots = body.robots;
    }
    if (typeof body?.is_active === "boolean") patch.is_active = body.is_active;
    if (Object.keys(patch).length === 0) return adminError(request, "No changes provided", 400);

    const admin = createAdminClient();
    const { data: before } = await (admin.from("cms_pages" as any) as any).select("slug, title, is_active").eq("id", id).maybeSingle();
    const { data, error } = await (admin.from("cms_pages" as any) as any)
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq("id", id)
      .select(SELECT)
      .single();
    if (error) {
      if (error instanceof Error && /unique|duplicate/i.test(error.message)) {
        return adminError(request, "That page slug already exists", 409);
      }
      throw error;
    }

    await logAdminAction({
      action: "UPDATE_CMS_PAGE",
      resourceType: "cms_pages",
      resourceId: id,
      before: before ?? null,
      after: patch,
      request,
    });

    return NextResponse.json({ page: data });
  } catch {
    return adminError(request, "Failed to update page", 500);
  }
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const { id } = await params;

    const admin = createAdminClient();
    const { data: before } = await (admin.from("cms_pages" as any) as any).select("slug, title").eq("id", id).maybeSingle();
    const { error } = await (admin.from("cms_pages" as any) as any).delete().eq("id", id);
    if (error) throw error;

    await logAdminAction({
      action: "DELETE_CMS_PAGE",
      resourceType: "cms_pages",
      resourceId: id,
      before: before ?? null,
      request,
    });

    return NextResponse.json({ ok: true });
  } catch {
    return adminError(request, "Failed to delete page", 500);
  }
}
