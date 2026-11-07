import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";
import { logAdminAction } from "@/lib/audit";

const KEY_RE = /^[a-z0-9][a-z0-9._-]{2,80}$/;

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { data, error } = await (admin.from("cms_global_settings" as any) as any).select("key, value, description, updated_at").order("key");
    if (error) throw error;
    return NextResponse.json({ settings: data ?? [] });
  } catch {
    return adminError(request, "Failed to load settings", 500);
  }
}

export async function PUT(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const body = await request.json().catch(() => null);
    const settings = body?.settings;
    if (typeof settings !== "object" || settings === null || Array.isArray(settings)) {
      return adminError(request, "settings object required", 400);
    }
    const rows = Object.entries(settings)
      .filter(([k, v]) => KEY_RE.test(k) && typeof v === "string" && (v as string).length <= 5000)
      .map(([key, value]) => ({ key, value: value as string, updated_at: new Date().toISOString() }));
    if (rows.length === 0) return adminError(request, "No valid settings provided", 400);

    const admin = createAdminClient();
    const { data, error } = await (admin.from("cms_global_settings" as any) as any)
      .upsert(rows, { onConflict: "key" })
      .select("key, value, description, updated_at");
    if (error) throw error;

    await logAdminAction({
      action: "UPDATE_CMS_GLOBAL_SETTINGS",
      resourceType: "cms_global_settings",
      resourceId: "global",
      after: { keys: rows.map((r) => r.key) },
      request,
    });

    return NextResponse.json({ settings: data ?? [] });
  } catch {
    return adminError(request, "Failed to save settings", 500);
  }
}
