import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";
import { logAdminAction } from "@/lib/audit";
import { clampInt, clampLimit, escapeIlike } from "@/lib/validate";

const KEY_RE = /^[a-z0-9][a-z0-9._-]{2,120}$/;
const CONTENT_TYPES = ["text", "textarea", "image", "link", "richtext"];
const PREFIX_RE = /^[a-z0-9][a-z0-9._-]*\.$/;

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const params = request.nextUrl.searchParams;
    const search = params.get("q") ?? "";
    const pageId = params.get("pageId") ?? "";
    const page = clampInt(params.get("page"), 1);
    const limit = clampLimit(params.get("limit"), 200, 50);
    const from = (page - 1) * limit;
    // Key prefixes let a caller fetch the site-settings subset without also
    // pulling every marketing string (the Site settings tab used to filter the
    // whole CMS table in the browser).
    const prefixes = (params.get("prefix") ?? "")
      .split(",")
      .map((p) => p.trim().toLowerCase())
      .filter((p) => PREFIX_RE.test(p));
    const byUpdated = params.get("sort") === "updated";

    let query = (admin.from("cms_content" as any) as any)
      .select("id, key, page_id, content_type, draft_value, published_value, description, friendly_name, updated_at", {
        count: "exact",
      })
      .order(byUpdated ? "updated_at" : "key", { ascending: !byUpdated })
      .range(from, from + limit - 1);
    if (search.trim()) query = query.ilike("key", `%${escapeIlike(search.trim())}%`);
    if (pageId) query = query.eq("page_id", pageId);
    if (prefixes.length > 0) query = query.or(prefixes.map((p) => `key.like.${p}%`).join(","));
    const { data, error, count } = await query;
    if (error) throw error;
    return NextResponse.json({ entries: data ?? [], total: count ?? 0, page, limit });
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
