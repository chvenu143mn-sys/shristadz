import { NextRequest, NextResponse } from "next/server";
import { logAdminAction } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminOrResponse } from "@/lib/session";

export async function GET(request: Request) {
  const auth = await requireAdminOrResponse(request);
  if ("error" in auth) return auth.error;
  const admin = createAdminClient();
  const { data } = await admin.from("AppSetting").select("key, value").in("key", ["maintenance_mode", "maintenance_message", "maintenance_windows"]);
  const map: Record<string, string> = {};
  for (const r of data ?? []) map[r.key] = r.value;
  return NextResponse.json({
    enabled: map.maintenance_mode === "true",
    message: map.maintenance_message ?? "",
    windows: map.maintenance_windows ? JSON.parse(map.maintenance_windows) : [],
  });
}

export async function POST(request: NextRequest) {
  const auth = await requireAdminOrResponse(request);
  if ("error" in auth) return auth.error;
  const body = await request.json().catch(() => null);
  const admin = createAdminClient();
  if (typeof body?.enabled === "boolean") {
    await admin.from("AppSetting").upsert({ key: "maintenance_mode", value: String(body.enabled) }, { onConflict: "key" });
  }
  if (typeof body?.message === "string") {
    await admin.from("AppSetting").upsert({ key: "maintenance_message", value: body.message.slice(0, 500) }, { onConflict: "key" });
  }
  if (Array.isArray(body?.windows)) {
    await admin.from("AppSetting").upsert({ key: "maintenance_windows", value: JSON.stringify(body.windows.slice(0, 10)) }, { onConflict: "key" });
  }
  await logAdminAction({
    action: "maintenance.update",
    resourceType: "AppSetting",
    after: { enabled: body?.enabled ?? null, hasMessage: typeof body?.message === "string" },
    request,
  });
  return NextResponse.json({ ok: true });
}
