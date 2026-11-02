import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { logAdminAction } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";

export async function GET(request: Request) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { data } = await admin.from("AppSetting").select("key, value").in("key", ["maintenance_mode", "maintenance_message", "maintenance_windows"]);
    const map: Record<string, string> = {};
    for (const r of data ?? []) map[r.key] = r.value;
    let windows: unknown = [];
    try {
      const parsed = map.maintenance_windows ? JSON.parse(map.maintenance_windows) : [];
      windows = Array.isArray(parsed) ? parsed : [];
    } catch (error) {
      // A bad free-text row must not make the whole maintenance state unreadable.
      console.error("[admin-maintenance] invalid maintenance_windows value:", error);
      windows = [];
    }
    return NextResponse.json({
      enabled: map.maintenance_mode === "true",
      message: map.maintenance_message ?? "",
      windows,
    });
  } catch (error) {
    console.error("Admin maintenance API error:", error);
    return adminError(request, "Failed to fetch maintenance state", 500);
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
    const admin = createAdminClient();
    const writes: SettingWrite[] = [];
    if (typeof body?.enabled === "boolean") {
      writes.push({ key: "maintenance_mode", value: String(body.enabled) });
    }
    if (typeof body?.message === "string") {
      writes.push({ key: "maintenance_message", value: body.message.slice(0, 500) });
    }
    if (Array.isArray(body?.windows)) {
      writes.push({
        key: "maintenance_windows",
        value: JSON.stringify(body.windows.slice(0, 10)),
      });
    }
    for (const write of writes) await upsertSetting(admin, write);
    await logAdminAction({
      action: "maintenance.update",
      resourceType: "AppSetting",
      after: { enabled: body?.enabled ?? null, hasMessage: typeof body?.message === "string" },
      request,
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    // A silently-dropped upsert reports { ok: true } to the operator while the
    // window never changes  -  the maintenance page then reads back the old
    // state with no explanation. Surface the failure instead.
    console.error("Admin maintenance update API error:", error);
    return adminError(request, "Failed to update maintenance state", 500);
  }
}
