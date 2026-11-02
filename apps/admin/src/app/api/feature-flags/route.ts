import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { logAdminAction } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";

const FLAGS = ["live_shopping", "ai_product_tagger", "brand_campaigns", "one_tap_checkout"] as const;

export async function GET(request: Request) {
  const auth = await requireAdminWithRateLimit(request);
  if ("error" in auth) return auth.error;
  const admin = createAdminClient();
  const { data } = await admin.from("AppSetting").select("key, value").in("key", FLAGS.map((f) => `feature:${f}`));
  const map: Record<string, string> = {};
  for (const r of data ?? []) map[r.key] = r.value;
  const flags = FLAGS.map((name) => {
    const raw = map[`feature:${name}`];
    let enabled = false, rollout = 0;
    try { const j = raw ? JSON.parse(raw) : null; enabled = !!j?.enabled; rollout = Number(j?.rollout ?? 0); } catch {
      // One malformed flag row must not fail the whole flags response  -  the enabled=false, rollout=0 defaults set above stand.
    }
    return { id: name, name, enabled, rollout, description: name.replace(/_/g, " ") };
  });
  return NextResponse.json({ flags });
}

export async function POST(request: NextRequest) {
  const auth = await requireAdminWithRateLimit(request);
  if ("error" in auth) return auth.error;
  const body = await request.json().catch(() => null);
  const name = String(body?.name ?? "");
  const enabled = Boolean(body?.enabled);
  const rollout = Math.max(0, Math.min(100, Number(body?.rollout ?? 0)));
  if (!(FLAGS as readonly string[]).includes(name)) return adminError(request, "unknown flag", 400);
  const admin = createAdminClient();
  const value = JSON.stringify({ enabled, rollout });
  const { error } = await admin.from("AppSetting").upsert({ id: `feature:${name}`, key: `feature:${name}`, value }, { onConflict: "key" });
  if (error) {
    console.error("[admin-feature-flags] upsert failed:", error);
    return adminError(request, "Request failed", 500);
  }
  await logAdminAction({
    action: "feature-flag.update",
    resourceType: "AppSetting",
    resourceId: `feature:${name}`,
    after: { enabled, rollout },
    request,
  });
  return NextResponse.json({ ok: true });
}
