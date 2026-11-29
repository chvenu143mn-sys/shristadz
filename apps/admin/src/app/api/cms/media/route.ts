import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";
import { logAdminAction } from "@/lib/audit";
import { clampInt, clampLimit } from "@/lib/validate";

const MEDIA_TYPES = ["image", "video", "document"];

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { searchParams } = new URL(request.url);
    const page = clampInt(searchParams.get("page"), 1);
    const limit = clampLimit(searchParams.get("limit"), 200, 100);
    const from = (page - 1) * limit;

    const { data, error, count } = await (admin.from("cms_media" as any) as any)
      .select("*", { count: "exact" })
      .order("created_at", { ascending: false })
      .range(from, from + limit - 1);
    if (error) throw error;
    return NextResponse.json({ media: data ?? [], total: count ?? 0, page, limit });
  } catch {
    return adminError(request, "Failed to load media", 500);
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const body = await request.json().catch(() => null);
    const url = typeof body?.url === "string" ? body.url.trim() : "";
    const alt = typeof body?.alt === "string" ? body.alt.trim() || null : null;
    const mediaType = MEDIA_TYPES.includes(body?.mediaType) ? body.mediaType : "image";
    const filename = typeof body?.filename === "string" ? body.filename.trim() || null : null;

    if (!url || !/^https?:\/\//.test(url) || url.length > 2000) {
      return adminError(request, "Valid absolute media URL required", 400);
    }

    const admin = createAdminClient();
    const { data, error } = await (admin.from("cms_media" as any) as any)
      .insert({ url, alt, media_type: mediaType, filename, uploaded_by: auth.user.id })
      .select("*")
      .single();
    if (error) throw error;

    await logAdminAction({
      action: "ADD_CMS_MEDIA",
      resourceType: "cms_media",
      resourceId: data.id,
      after: { url, mediaType },
      request,
    });

    return NextResponse.json({ media: data }, { status: 201 });
  } catch {
    return adminError(request, "Failed to add media", 500);
  }
}
