import { NextRequest, NextResponse } from "next/server";
import { logAdminAction } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminOrResponse } from "@/lib/session";

/**
 * Admin editor for the public pricing surface.
 *
 * Stored as a JSON string in AppSetting under `pricing_config` (the column is
 * `text`). The main app reads it in src/lib/pricing-config.ts and merges it
 * over safe defaults, so a malformed save degrades to defaults rather than
 * breaking the billing page.
 *
 * NOTE: limits (videos/month, resolution, analytics, badge) are NOT editable
 * here. They are authoritative in src/lib/entitlements.ts and enforced by the
 * upload gate, so allowing them to be edited from the panel would let the
 * pricing page advertise a quota the backend does not honour.
 */

const KEY = "pricing_config";
const MAX_BYTES = 64_000;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export async function GET(request: Request) {
  const auth = await requireAdminOrResponse(request);
  if ("error" in auth) return auth.error;

  const admin = createAdminClient();
  const { data } = await admin.from("AppSetting").select("value").eq("key", KEY).maybeSingle();

  if (!data?.value) return NextResponse.json({ config: null }, { status: 200 });

  try {
    return NextResponse.json({ config: JSON.parse(data.value) });
  } catch {
    return NextResponse.json(
      { config: null, warning: "Stored pricing config is not valid JSON and is being ignored." },
      { status: 200 }
    );
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireAdminOrResponse(request);
  if ("error" in auth) return auth.error;

  const raw = await request.text();
  if (raw.length > MAX_BYTES) {
    return NextResponse.json({ error: "Config too large" }, { status: 413 });
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (!isRecord(parsed) || !isRecord(parsed.config)) {
    return NextResponse.json({ error: "Missing config object" }, { status: 400 });
  }

  const serialized = JSON.stringify(parsed.config);
  const admin = createAdminClient();
  const { error } = await admin
    .from("AppSetting")
    .upsert({ key: KEY, value: serialized }, { onConflict: "key" });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await logAdminAction({
    action: "pricing.update",
    resourceType: "AppSetting",
    after: { key: KEY, bytes: serialized.length },
    request,
  });

  return NextResponse.json({ ok: true });
}
