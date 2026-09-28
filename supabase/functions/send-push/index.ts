import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const ENV_VAPID_PRIVATE_KEY = Deno.env.get("VAPID_PRIVATE_KEY") ?? "";
const ENV_VAPID_PUBLIC_KEY = Deno.env.get("VAPID_PUBLIC_KEY") ?? "";
const ENV_VAPID_SUBJECT = Deno.env.get("VAPID_SUBJECT") ?? "mailto:admin@getnayi.com";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

const BASE_URL = "https://www.getnayi.com";

const ALLOWED_ROUTES = [
  "/feed",
  "/discover",
  "/activity",
  "/profile",
  "/settings",
  "/legal",
  "/u/",
  "/video/",
  "/brand/",
  "/category/",
  "/creator/",
  "/search",
  "/trending",
  "/notifications",
];

function isAllowedUrl(url: string): boolean {
  try {
    const parsed = new URL(url, BASE_URL);
    if (parsed.origin !== BASE_URL) return false;
    return ALLOWED_ROUTES.some((r) => parsed.pathname.startsWith(r));
  } catch {
    return false;
  }
}

function getNotificationRedirectUrl(type: string, data: Record<string, unknown>): string {
  switch (type) {
    case "LIKE":
    case "COMMENT":
      return typeof data.videoId === "string" && data.videoId
        ? `/video/${data.videoId}`
        : "/activity";
    case "FOLLOW":
      return typeof data.actorUsername === "string" && data.actorUsername
        ? `/u/${data.actorUsername}`
        : "/activity";
    case "PRODUCT_UPDATE":
    case "PRICE_DROP":
      return typeof data.productId === "string" && data.productId
        ? `/feed?product=${data.productId}`
        : "/activity";
    case "POLICY_UPDATE":
      return typeof data.slug === "string" && data.slug ? `/legal/${data.slug}` : "/legal";
    case "broadcast":
      return typeof data.destination === "string" && data.destination && isAllowedUrl(data.destination)
        ? data.destination
        : "/activity";
    case "SUBSCRIPTION":
      return "/settings/billing";
    case "MODERATION":
    case "REPORT_UPDATE":
      return typeof data.videoId === "string" && data.videoId
        ? `/video/${data.videoId}`
        : "/activity";
    case "SECURITY":
    case "SYSTEM":
    default:
      return "/activity";
  }
}

const TYPE_PREF_MAP: Record<string, string> = {
  LIKE: "likes",
  COMMENT: "comments",
  FOLLOW: "followers",
  MENTION: "mentions",
  PRODUCT_UPDATE: "product_updates",
  PRICE_DROP: "price_drops",
  CREATOR_UPDATE: "creator_updates",
  BRAND_OPPORTUNITY: "brand_opportunities",
  POLICY_UPDATE: "legal_updates_push",
  SECURITY: "security_alerts",
};

interface SubscriptionRow {
  endpoint: string;
  p256dh: string;
  auth_key: string;
}

serve(async (req: Request) => {
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { "Content-Type": "application/json" },
    });
  }

  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return new Response(JSON.stringify({ error: "Missing authorization" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const token = authHeader.slice(7);

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  // Valid callers: the project service-role key OR the rotating dispatch secret
  // stored in app_setting (sent by the DB trigger and queue processor).
  const isServiceRole = SUPABASE_SERVICE_ROLE_KEY.length > 0 && token === SUPABASE_SERVICE_ROLE_KEY;
  let isDispatcher = false;
  if (!isServiceRole) {
    const { data: secretRow } = await supabase
      .from("app_setting")
      .select("value")
      .eq("key", "push_dispatch_secret")
      .maybeSingle();
    const dispatchSecret = (secretRow as { value?: string } | null)?.value ?? "";
    isDispatcher = dispatchSecret.length > 0 && token === dispatchSecret;
  }
  if (!isServiceRole && !isDispatcher) {
    return new Response(JSON.stringify({ error: "Forbidden" }), {
      status: 403,
      headers: { "Content-Type": "application/json" },
    });
  }

  // Resolve VAPID keys: app_setting is authoritative, env vars are fallback.
  // This guarantees the private key always matches the public key clients subscribe with.
  const { data: vapidRows } = await supabase
    .from("app_setting")
    .select("key, value")
    .in("key", ["vapid_public_key", "vapid_private_key", "vapid_subject"]);
  const vapidMap: Record<string, string> = {};
  for (const r of (vapidRows as { key: string; value: string }[]) ?? []) {
    vapidMap[r.key] = r.value;
  }
  const VAPID_PUBLIC_KEY = vapidMap.vapid_public_key || ENV_VAPID_PUBLIC_KEY;
  const VAPID_PRIVATE_KEY = vapidMap.vapid_private_key || ENV_VAPID_PRIVATE_KEY;
  const VAPID_SUBJECT = vapidMap.vapid_subject || ENV_VAPID_SUBJECT;

  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) {
    return new Response(
      JSON.stringify({ error: "VAPID keys not configured on the Edge Function" }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }

  let payload: {
    notification_id?: string;
    user_id?: string;
    type?: string;
    title?: string;
    body?: string;
    url?: string;
    data?: Record<string, unknown>;
  };
  try {
    payload = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  if (!payload.user_id) {
    return new Response(
      JSON.stringify({ error: "Missing required field: user_id" }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  // Source of truth: the persisted notification row (fallback to request body).
  // The queue-retry caller (process_push_queue) sends ONLY notification_id +
  // user_id + channel_hint, so type/title must be resolved from the row before
  // validation — requiring them in the body made every retry 400, and the
  // notification was then lost after 5 doomed attempts.
  let title = payload.title ?? "";
  let body = payload.body ?? "";
  let data: Record<string, unknown> = payload.data ?? {};
  if (payload.notification_id) {
    const { data: row } = await supabase
      .from("Notification")
      .select("type, title, body, data")
      .eq("id", payload.notification_id)
      .maybeSingle();
    if (!row) {
      // The notification itself is gone (account purge, dedupe delete):
      // settle the queue row instead of burning five doomed retries.
      await supabase
        .from("push_delivery_queue")
        .update({ status: "skipped", last_error: "notification_missing" })
        .eq("notification_id", payload.notification_id)
        .eq("user_id", payload.user_id)
        .eq("status", "pending");
      return new Response(JSON.stringify({ ok: true, skipped: "notification_missing" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    const nrow = row as {
      type?: string | null;
      title?: string | null;
      body?: string | null;
      data?: Record<string, unknown> | null;
    };
    if (!payload.type) payload.type = nrow.type ?? undefined;
    title = nrow.title ?? title;
    body = nrow.body ?? body;
    if (nrow.data && typeof nrow.data === "object") data = nrow.data;
  }

  if (!payload.type) {
    return new Response(
      JSON.stringify({ error: "Missing required fields: user_id, type" }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  // Preference gate
  const { data: prefs } = await supabase
    .rpc("get_user_notification_preferences", { p_user_id: payload.user_id })
    .single();
  if (prefs) {
    const prefKey = TYPE_PREF_MAP[payload.type];
    if (prefKey && prefs[prefKey as keyof typeof prefs] === false) {
      await supabase
        .from("push_delivery_queue")
        .update({ status: "skipped", last_error: "preference_off" })
        .eq("notification_id", payload.notification_id ?? "")
        .eq("user_id", payload.user_id);
      return new Response(JSON.stringify({ ok: true, skipped: "preference_off" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
  }

  // Active subscriptions
  const { data: subs } = await supabase.rpc("get_user_push_subscriptions", {
    p_user_id: payload.user_id,
  });
  if (!subs?.length) {
    await supabase
      .from("push_delivery_queue")
      .update({ status: "skipped", last_error: "no_subscriptions" })
      .eq("notification_id", payload.notification_id ?? "")
      .eq("user_id", payload.user_id);
    return new Response(JSON.stringify({ ok: true, skipped: "no_subscriptions" }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }

  const url = payload.url && isAllowedUrl(payload.url)
    ? payload.url
    : BASE_URL + getNotificationRedirectUrl(payload.type, data);

  const notificationPayload = JSON.stringify({
    notificationId: payload.notification_id ?? "",
    type: payload.type,
    title,
    body,
    url,
    data,
  });

  let sent = 0;
  let failed = 0;
  let expired = 0;

  for (const sub of subs as SubscriptionRow[]) {
    try {
      await webpush.sendNotification(
        {
          endpoint: sub.endpoint,
          keys: {
            p256dh: sub.p256dh,
            auth: sub.auth_key,
          },
        },
        notificationPayload,
        {
          TTL: 86400,
          urgency: "normal",
          vapidDetails: {
            subject: VAPID_SUBJECT,
            publicKey: VAPID_PUBLIC_KEY,
            privateKey: VAPID_PRIVATE_KEY,
          },
        }
      );
      sent++;
      // Provider-accepted event (per user, honest metric)
      await supabase.from("notification_events").insert({
        notification_id: payload.notification_id ?? "",
        user_id: payload.user_id,
        event_type: "sent",
        channel: "web",
      });
    } catch (err) {
      const status = (err as { statusCode?: number })?.statusCode;
      if (status === 404 || status === 410) {
        expired++;
        await supabase.rpc("mark_push_subscription_expired", { p_endpoint: sub.endpoint });
      } else {
        failed++;
        console.error("push send failed", status, (err as Error)?.message);
      }
    }
  }

  // Mark queue row outcome
  if (payload.notification_id) {
    if (sent > 0) {
      await supabase
        .from("push_delivery_queue")
        .update({ status: "sent", sent_at: new Date().toISOString(), last_error: failed > 0 ? `${failed} failed` : null })
        .eq("notification_id", payload.notification_id)
        .eq("user_id", payload.user_id)
        .eq("status", "pending");
    } else if (failed > 0) {
      await supabase
        .from("push_delivery_queue")
        .update({ status: "pending", last_error: "send failed, retrying" })
        .eq("notification_id", payload.notification_id)
        .eq("user_id", payload.user_id)
        .eq("status", "pending");
    }
  }

  return new Response(
    JSON.stringify({ ok: true, sent, failed, expired }),
    { status: 200, headers: { "Content-Type": "application/json" } }
  );
});
