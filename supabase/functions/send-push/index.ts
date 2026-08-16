import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const VAPID_PRIVATE_KEY = Deno.env.get("VAPID_PRIVATE_KEY") ?? "";
const VAPID_PUBLIC_KEY = Deno.env.get("VAPID_PUBLIC_KEY") ?? "";
const VAPID_SUBJECT = Deno.env.get("VAPID_SUBJECT") ?? "mailto:admin@getnayi.com";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

if (VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY) {
  webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
}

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

const BASE_URL = "https://www.getnayi.com";

function isAllowedUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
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
      return data.videoId ? `/feed?v=${data.videoId}` : "/activity";
    case "FOLLOW":
      return data.userId ? `/u/${data.userId}` : "/activity";
    case "PRODUCT_UPDATE":
    case "PRICE_DROP":
      return data.productId ? `/feed?product=${data.productId}` : "/activity";
    case "POLICY_UPDATE":
      return data.slug ? `/legal/${data.slug}` : "/legal";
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

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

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

  if (!payload.user_id || !payload.type || !payload.title) {
    return new Response(
      JSON.stringify({ error: "Missing required fields: user_id, type, title" }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) {
    return new Response(
      JSON.stringify({ error: "VAPID keys not configured on the Edge Function" }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }

  const { data: prefs } = await supabase
    .rpc("get_user_notification_preferences", { p_user_id: payload.user_id })
    .single();

  if (prefs) {
    const prefKey = TYPE_PREF_MAP[payload.type];
    if (prefKey && prefs[prefKey] === false) {
      return new Response(JSON.stringify({ ok: true, skipped: "preference_off" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
  }

  const { data: subs } = await supabase
    .rpc("get_user_push_subscriptions", { p_user_id: payload.user_id });

  if (!subs?.length) {
    return new Response(JSON.stringify({ ok: true, skipped: "no_subscriptions" }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }

  const url = payload.url && isAllowedUrl(payload.url)
    ? payload.url
    : BASE_URL + getNotificationRedirectUrl(payload.type, payload.data ?? {});

  const notificationPayload = JSON.stringify({
    notificationId: payload.notification_id ?? "",
    type: payload.type,
    title: payload.title,
    body: payload.body ?? "",
    url,
    data: payload.data ?? {},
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
    } catch (err) {
      const status = (err as { statusCode?: number })?.statusCode;
      if (status === 404 || status === 410) {
        expired++;
        await supabase.rpc("mark_push_subscription_expired", { p_endpoint: sub.endpoint });
      } else {
        failed++;
      }
    }
  }

  return new Response(
    JSON.stringify({ ok: true, sent, failed, expired }),
    { status: 200, headers: { "Content-Type": "application/json" } }
  );
});
