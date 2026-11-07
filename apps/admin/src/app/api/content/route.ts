import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";
import { logAdminAction } from "@/lib/audit";

const KEY_RE = /^[a-z0-9][a-z0-9._-]{2,120}$/;
const CONTENT_TYPES = ["text", "textarea", "image", "link", "richtext"];

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const search = request.nextUrl.searchParams.get("q") ?? "";
    const pageId = request.nextUrl.searchParams.get("pageId") ?? "";
    const limit = Math.min(Number(request.nextUrl.searchParams.get("limit") ?? 500) || 500, 2000);

    let query = (admin.from("cms_content" as any) as any)
      .select("id, key, page_id, content_type, draft_value, published_value, description, friendly_name, updated_at")
      .order("key")
      .limit(limit);
    if (search.trim()) query = query.ilike("key", `%${search.trim()}%`);
    if (pageId) query = query.eq("page_id", pageId);
    const { data, error } = await query;
    if (error) throw error;
    return NextResponse.json({ entries: data ?? [] });
  } catch {
    return adminError(request, "Failed to load CMS content", 500);
  }
}

export async function PUT(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const body = await request.json().catch(() => null);
    const id = typeof body?.id === "string" && body.id ? body.id : null;
    const key = body?.key;
    const draftValue = typeof body?.value === "string" ? body.value : "";
    const description = typeof body?.description === "string" ? body.description.trim() || null : null;
    const friendlyName = typeof body?.friendlyName === "string" ? body.friendlyName.trim().slice(0, 120) || null : null;
    const contentType = CONTENT_TYPES.includes(body?.contentType) ? body.contentType : "text";
    const pageId = typeof body?.pageId === "string" && body.pageId ? body.pageId : null;

    if (typeof key !== "string" || !KEY_RE.test(key)) {
      return adminError(request, "Valid content key required (lowercase letters, numbers, . _ -)", 400);
    }
    if (draftValue.length > 20000) {
      return adminError(request, "Value too long (max 20000 characters)", 400);
    }

    const admin = createAdminClient();
    const base = { key, draft_value: draftValue, description, friendly_name: friendlyName, content_type: contentType, page_id: pageId, updated_at: new Date().toISOString() };

    if (id) {
      // Editing an existing entry: update by id (key uniqueness still enforced
      // by the DB, so a key collision surfaces as a 409 below).
      const { data, error } = await (admin.from("cms_content" as any) as any)
        .update(base)
        .eq("id", id)
        .select("id, key, page_id, content_type, draft_value, published_value, description, friendly_name, updated_at")
        .single();
      if (error) throw error;

      await logAdminAction({
        action: "UPDATE_CMS_DRAFT",
        resourceType: "cms_content",
        resourceId: data.id,
        after: { key: data.key, contentType: data.content_type, draftChanged: true },
        request,
      });

      return NextResponse.json({ entry: data });
    }

    // Creating a new entry: insert only if the key is free. ignoreDuplicates
    // makes the upsert a no-op on conflict, so the 409 path is deterministic
    // instead of relying on the DB error text.
    const { data, error } = await (admin.from("cms_content" as any) as any)
      .upsert(base, { onConflict: "key", ignoreDuplicates: true })
      .select("id, key, page_id, content_type, draft_value, published_value, description, friendly_name, updated_at")
      .maybeSingle();
    if (error) throw error;
    if (!data) {
      return adminError(request, "That content key already exists", 409);
    }

    await logAdminAction({
      action: "UPDATE_CMS_DRAFT",
      resourceType: "cms_content",
      resourceId: data.id,
      after: { key: data.key, contentType: data.content_type, draftChanged: true },
      request,
    });

    return NextResponse.json({ entry: data });
  } catch (error) {
    if (error instanceof Error && /unique|duplicate/i.test(error.message)) {
      return adminError(request, "That content key already exists", 409);
    }
    return adminError(request, "Failed to save content draft", 500);
  }
}
