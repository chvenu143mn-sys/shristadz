import { NextRequest, NextResponse } from "next/server";
import { logAdminAction } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";

export async function GET(request: Request) {
  const auth = await requireAdminWithRateLimit(request);
  if ("error" in auth) return auth.error;
  const admin = createAdminClient();
  const { data } = await admin.from("AppSetting").select("key, value").in("key", ["site_name", "support_email", "default_language", "autoplay", "show_views", "signups_open"]);
  const map: Record<string, string> = {};
  for (const r of data ?? []) map[r.key] = r.value;
  return NextResponse.json({
    siteName: map.site_name ?? "Getnayi",
    supportEmail: map.support_email ?? "support@getnayi.com",
    language: map.default_language ?? "English",
    autoplay: map.autoplay !== "false",
    showViews: map.show_views !== "false",
    signupsOpen: map.signups_open !== "false",
  });
}

export async function POST(request: NextRequest) {
  const auth = await requireAdminWithRateLimit(request);
  if ("error" in auth) return auth.error;
  const body = await request.json().catch(() => null);
  const admin = createAdminClient();
  const upserts: Array<{ id: string; key: string; value: string }> = [];
  if (typeof body?.siteName === "string") upserts.push({ id: "site_name", key: "site_name", value: body.siteName.slice(0, 80) });
  if (typeof body?.supportEmail === "string") upserts.push({ id: "support_email", key: "support_email", value: body.supportEmail.slice(0, 120) });
  if (typeof body?.language === "string") upserts.push({ id: "default_language", key: "default_language", value: body.language.slice(0, 20) });
  if (typeof body?.autoplay === "boolean") upserts.push({ id: "autoplay", key: "autoplay", value: String(body.autoplay) });
  if (typeof body?.showViews === "boolean") upserts.push({ id: "show_views", key: "show_views", value: String(body.showViews) });
  if (typeof body?.signupsOpen === "boolean") upserts.push({ id: "signups_open", key: "signups_open", value: String(body.signupsOpen) });
  if (upserts.length > 0) await admin.from("AppSetting").upsert(upserts, { onConflict: "key" });
  await logAdminAction({
    action: "settings.update",
    resourceType: "AppSetting",
    after: { keys: upserts.map((u) => u.key) },
    request,
  });
  return NextResponse.json({ ok: true });
}
