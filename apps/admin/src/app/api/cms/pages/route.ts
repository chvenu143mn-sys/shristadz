import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";
import { logAdminAction } from "@/lib/audit";

const SLUG_RE = /^[a-z0-9][a-z0-9/-]{0,120}$/;
const ROBOTS = ["index,follow", "noindex,nofollow", "index,nofollow", "noindex,follow"];

const SELECT = "id, slug, title, description, seo_title, seo_description, seo_og_title, seo_og_description, seo_og_image, robots, is_active, created_at, updated_at";

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { data, error } = await (admin.from("cms_pages" as any) as any)
      .select(SELECT)
      .order("slug")
      .limit(500);
    if (error) throw error;
    return NextResponse.json({ pages: data ?? [] });
  } catch {
    return adminError(request, "Failed to load SEO pages", 500);
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const body = await request.json().catch(() => null);
    const slug = typeof body?.slug === "string" ? body.slug.trim().toLowerCase() : "";
    if (!SLUG_RE.test(slug)) {
      return adminError(request, "Valid page slug required (lowercase letters, numbers, / -)", 400);
    }
    const robots = ROBOTS.includes(body?.robots) ? body.robots : "index,follow";

    const admin = createAdminClient();
    const { data, error } = await (admin.from("cms_pages" as any) as any)
      .insert({
        slug,
        title: typeof body?.title === "string" ? body.title.trim().slice(0, 200) : "",
        description: typeof body?.description === "string" ? body.description.trim().slice(0, 500) || null : null,
        seo_title: typeof body?.seo_title === "string" ? body.seo_title.trim().slice(0, 200) || null : null,
        seo_description: typeof body?.seo_description === "string" ? body.seo_description.trim().slice(0, 500) || null : null,
        seo_og_title: typeof body?.seo_og_title === "string" ? body.seo_og_title.trim().slice(0, 200) || null : null,
        seo_og_description: typeof body?.seo_og_description === "string" ? body.seo_og_description.trim().slice(0, 500) || null : null,
        seo_og_image: typeof body?.seo_og_image === "string" ? body.seo_og_image.trim().slice(0, 2000) || null : null,
        robots,
        is_active: body?.is_active !== false,
      })
      .select(SELECT)
      .single();
    if (error) {
      if (error instanceof Error && /unique|duplicate/i.test(error.message)) {
        return adminError(request, "That page slug already exists", 409);
      }
      throw error;
    }

    await logAdminAction({
      action: "CREATE_CMS_PAGE",
      resourceType: "cms_pages",
      resourceId: data.id,
      after: { slug: data.slug, title: data.title, isActive: data.is_active },
      request,
    });

    return NextResponse.json({ page: data }, { status: 201 });
  } catch {
    return adminError(request, "Failed to create page", 500);
  }
}
