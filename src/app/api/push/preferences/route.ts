import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { rateLimit, rateLimitedResponse, ipKey } from "@/lib/rate-limit";
import { noStoreHeaders, jsonError } from "@/lib/http";
import { ALLOWED_KEYS } from "@/lib/notifications/preference-keys";

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return jsonError("Unauthorized", 401);
  }

  // Per-user preferences: never cacheable. Every sibling private GET
  // (/api/notifications, /api/notifications/unread, /api/push/vapid-public-key)
  // sets no-store; this one did not.
  const { data } = await supabase.rpc("get_my_notification_preferences");
  return NextResponse.json(data?.[0] ?? {}, { headers: noStoreHeaders() });
}

export async function POST(request: Request) {
  const rl = await rateLimit({ key: `push_prefs:${ipKey(request)}`, limit: 30, windowMs: 60_000 });
  if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? 60_000);

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return jsonError("Unauthorized", 401);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON", 400);
  }

  const updates: Record<string, boolean> = {};
  for (const key of Object.keys(body)) {
    if (ALLOWED_KEYS.includes(key as (typeof ALLOWED_KEYS)[number])) {
      if (typeof body[key] === "boolean") {
        updates[key] = body[key];
      }
    }
  }

  if (Object.keys(updates).length === 0) {
    return jsonError("No valid preferences provided", 400);
  }

  const rpcParams: Record<string, boolean> = {};
  for (const [k, v] of Object.entries(updates)) {
    rpcParams[`p_${k}`] = v;
  }

  const { error } = await supabase.rpc("set_my_notification_preferences", rpcParams);

  if (error) {
    return jsonError("Failed to save", 500);
  }

  return NextResponse.json({ ok: true });
}
