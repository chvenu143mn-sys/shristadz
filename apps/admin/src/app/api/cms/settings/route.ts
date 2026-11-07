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

    // Validate EVERY entry up front; any invalid pair rejects the whole save
    // (no silent dropping).
    const invalid: string[] = [];
    const rows: { key: string; value: string; updated_at: string }[] = [];
    for (const [key, value] of Object.entries(settings)) {
      if (!KEY_RE.test(key)) {
        invalid.push(`${key} (invalid name)`);
        continue;
      }
      if (typeof value !== "string") {
        invalid.push(`${key} (must be text)`);
        continue;
      }
      if ((value as string).length > 5000) {
        invalid.push(`${key} (over 5000 characters)`);
        continue;
      }
      rows.push({ key, value: value as string, updated_at: new Date().toISOString() });
    }
    if (invalid.length > 0) {
      return adminError(request, `Invalid settings: ${invalid.join(", ")}`, 400);
    }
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
