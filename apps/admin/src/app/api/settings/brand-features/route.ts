import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { logAdminAction } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";

const KEY = "brand_features_enabled";

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { data, error } = await admin.from("AppSetting").select("value").eq("key", KEY).maybeSingle();
    if (error) throw error;
    const enabled = typeof data?.value === "string" && data.value.trim().toLowerCase() === "true";
    return NextResponse.json({ enabled });
  } catch (err) {
    console.error("[settings/brand-features] GET error:", err);
    return adminError(request, "Failed to load brand features setting", 500);
  }
}

type SettingWrite = { key: string; value: string };

async function upsertSetting(admin: ReturnType<typeof createAdminClient>, { key, value }: SettingWrite) {
  const { error } = await admin
    .from("AppSetting")
    .upsert({ id: key, key, value }, { onConflict: "key" });
  if (error) throw new Error(`AppSetting upsert failed for ${key}: ${error.message}`);
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;

    const body = await request.json().catch(() => null);
    const enabled = body?.enabled === true;

    const admin = createAdminClient();
    await upsertSetting(admin, { key: KEY, value: enabled ? "true" : "false" });
    await logAdminAction({
      action: "brand-features.update",
      resourceType: "AppSetting",
      after: { enabled },
    });

    return NextResponse.json({ enabled });
  } catch (err) {
    console.error("[settings/brand-features] POST error:", err);
    return adminError(request, "Failed to save brand features setting", 500);
  }
}
