import { NextResponse } from "next/server";
import { jsonError } from "@/lib/http";
import { createClient } from "@/lib/supabase/server";
import { rateLimit, rateLimitedResponse, ipKey } from "@/lib/rate-limit";
import { validatePushEndpoint } from "@/lib/notifications/push-endpoint";

export async function POST(request: Request) {
  const rl = await rateLimit({ key: `push_subscribe:${ipKey(request)}`, limit: 20, windowMs: 60_000 });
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

  const { endpoint, p256dh, auth: authKey } = body;
  if (!endpoint || !p256dh || !authKey) {
    return jsonError("Missing required fields: endpoint, p256dh, auth", 400);
  }

  if (typeof endpoint !== "string" || endpoint.length > 2048) {
    return jsonError("Invalid endpoint", 400);
  }

  // The sender issues a server-side POST to whatever endpoint is stored here,
  // so this value is an SSRF sink. Only the real browser push services are
  // accepted — see src/lib/notifications/push-endpoint.ts. Without this, an
  // authenticated user could persist a cloud-metadata or internal URL and have
  // the Edge Function fetch it on their behalf.
  const endpointCheck = validatePushEndpoint(endpoint);
  if (!endpointCheck.ok) {
    return jsonError("Unsupported push endpoint", 400);
  }

  // p256dh / auth are base64url-encoded keys. Cap length and restrict charset
  // so arbitrary blobs cannot be persisted through this endpoint.
  const KEY_RE = /^[A-Za-z0-9_-]+$/;
  if (
    typeof p256dh !== "string" ||
    p256dh.length < 16 ||
    p256dh.length > 200 ||
    !KEY_RE.test(p256dh)
  ) {
    return jsonError("Invalid p256dh key", 400);
  }
  if (
    typeof authKey !== "string" ||
    authKey.length < 8 ||
    authKey.length > 100 ||
    !KEY_RE.test(authKey)
  ) {
    return jsonError("Invalid auth key", 400);
  }

  const { error } = await supabase.rpc("upsert_push_subscription", {
    p_endpoint: endpoint,
    p_p256dh: p256dh,
    p_auth: authKey,
    p_user_agent: request.headers.get("user-agent") || undefined,
    p_device_name: undefined,
  });

  if (error) {
    return jsonError("Failed to save subscription", 500);
  }

  return NextResponse.json({ ok: true });
}
