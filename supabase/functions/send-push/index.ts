import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";
import { buildNotificationRoute } from "./routes.ts";
import { isAllowedRoute } from "./urls.ts";
import { dispatchFcm } from "./providers/fcm.ts";
import { classifyProviderStatus } from "./delivery-states.ts";
import { isAuthorizedBearer } from "./timing-safe.ts";
import { PREFERENCE_KEYS as TYPE_PREF_MAP, TYPE_PRIORITY, normalizeType } from "./types.ts";

const ENV_VAPID_PRIVATE_KEY = Deno.env.get("VAPID_PRIVATE_KEY") ?? "";
const ENV_VAPID_PUBLIC_KEY = Deno.env.get("VAPID_PUBLIC_KEY") ?? "";
const ENV_VAPID_SUBJECT = Deno.env.get("VAPID_SUBJECT") ?? "mailto:admin@getnayi.com";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

// Deep links are emitted as SAME-ORIGIN RELATIVE paths (see ./routes.ts).
// The previous hardcoded `BASE_URL = "https://www.getnayi.com"` broke deep
// linking for any user whose PWA is installed on the apex domain: the service
// worker compared full origins, rejected the www URL, and fell back to
// /activity. Relative paths resolve against whatever origin the app is on.

/** SHA-256 hex, matching the token_hash computed in the device migration. */
async function sha256Hex(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

interface SubscriptionRow {
  id: string;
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

  // Valid callers: the project service-role key OR the rotating dispatch secret
  // stored in app_setting (sent by the DB trigger and queue processor).
  //
  // Both are compared CONSTANT-TIME (see ./timing-safe.ts). `===` short-circuits
  // at the first differing byte, which makes the response time proportional to
  // the length of the correct prefix and turns this function into a byte-by-byte
  // oracle for the service-role key - a secret that bypasses RLS entirely. The
  // sibling `bunny-cleanup` Edge Function already compared its secret this way;
  // `send-push` was the outlier, and it is the more valuable target.
  //
  // The comparisons go through one helper rather than inlining the loop so the
  // behaviour is unit-testable outside the deployment runtime - this file's
  // auth path cannot otherwise be executed by any gate.
  const isServiceRole = isAuthorizedBearer(authHeader, SUPABASE_SERVICE_ROLE_KEY);
  let isDispatcher = false;
  if (!isServiceRole) {
    const { data: secretRow } = await supabase
      .from("app_setting")
      .select("value")
      .eq("key", "push_dispatch_secret")
      .maybeSingle();
    const dispatchSecret = (secretRow as { value?: string } | null)?.value ?? "";
    isDispatcher = isAuthorizedBearer(authHeader, dispatchSecret);
  }
  if (!isServiceRole && !isDispatcher) {
    return new Response(JSON.stringify({ error: "Forbidden" }), {
      status: 403,
      headers: { "Content-Type": "application/json" },
    });
  }

  // Resolve VAPID keys: app_setting is authoritative, env vars are fallback.
  // This guarantees the private key always matches the public key clients subscribe with.
  //
  // `fcm_enabled` rides the same read: it is the documented way to turn the
  // native path off WITHOUT a redeploy, so the sender must actually consult it —
  // otherwise the only working lever is deleting the service-account secrets,
  // which is an env change, not a switch. Fail-closed: absent key, empty value or
  // a failed read all mean "off".
  const { data: vapidRows } = await supabase
    .from("app_setting")
    .select("key, value")
    .in("key", ["vapid_public_key", "vapid_private_key", "vapid_subject", "fcm_enabled"]);
  const vapidMap: Record<string, string> = {};
  for (const r of (vapidRows as { key: string; value: string }[]) ?? []) {
    vapidMap[r.key] = r.value;
  }
  const VAPID_PUBLIC_KEY = vapidMap.vapid_public_key || ENV_VAPID_PUBLIC_KEY;
  const VAPID_PRIVATE_KEY = vapidMap.vapid_private_key || ENV_VAPID_PRIVATE_KEY;
  const VAPID_SUBJECT = vapidMap.vapid_subject || ENV_VAPID_SUBJECT;
  const fcmEnabled = vapidMap.fcm_enabled === "true";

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
    const prefKey = TYPE_PREF_MAP[normalizeType(payload.type)];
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

  // Quiet hours gate (spec Part 10D): if the user is inside their quiet
  // window for this type, DEFER rather than skip. The queue/ledger rows are
  // left pending with next_attempt_at set to the next allowed instant, so
  // process_push_queue delivers them after the window ends. Returns 200 so
  // the immediate dispatch path treats this as a clean deferral.
  const { data: quietRows } = await supabase
    .rpc("notification_quiet_hours_next_allowed", {
      p_user_id: payload.user_id,
      p_type: payload.type ?? null,
    })
    .single();
  const nextAllowed = (quietRows as { nextAllowedAt?: string | null } | null)?.nextAllowedAt ?? null;
  if (nextAllowed) {
    const reschedule = { next_attempt_at: nextAllowed, last_error: "quiet_hours" };
    await supabase
      .from("push_delivery_queue")
      .update(reschedule)
      .eq("notification_id", payload.notification_id ?? "")
      .eq("user_id", payload.user_id)
      .in("status", ["pending", "processing"]);
    await supabase
      .from("notification_deliveries")
      .update(reschedule)
      .eq("notification_id", payload.notification_id ?? "")
      .eq("user_id", payload.user_id)
      .in("state", ["PENDING", "RETRY_PENDING"]);
    return new Response(JSON.stringify({ ok: true, deferred: true, nextAttemptAt: nextAllowed }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }

  // Active web subscriptions AND active native devices. Both are consulted
  // before deciding there is nothing to deliver: previously only web
  // subscriptions were checked, so a user with a native device but no browser
  // subscription would have been short-circuited as "no_subscriptions".
  const { data: subs } = await supabase.rpc("get_user_push_subscriptions", {
    p_user_id: payload.user_id,
  });

  // Native push requires BOTH the stored switch (resolved above, fail-closed)
  // and valid credentials (checked inside the adapter). Either one missing means
  // no native send.
  let devices: Array<{ id: string; token: string; platform: "ANDROID" | "IOS" }> = [];
  try {
    const { data: deviceRows } = await supabase.rpc("get_user_device_registrations", {
      p_user_id: payload.user_id,
    });
    devices = ((deviceRows ?? []) as Array<Record<string, unknown>>)
      .filter((d) => typeof d.token === "string" && (d.token as string).length > 0)
      .filter((d) => d.platform === "ANDROID" || d.platform === "IOS")
      .map((d) => ({
        id: String(d.id),
        token: String(d.token),
        platform: d.platform as "ANDROID" | "IOS",
      }));
  } catch {
    // The device registry may not exist yet (migration not applied). Treat as
    // "no native devices" so Web Push is entirely unaffected.
    devices = [];
  }

  // Registered devices are counted separately from deliverable devices: a user
  // can have devices while the native path is switched off, and the queue
  // outcome should say so rather than claim there was nothing to send to.
  const deviceCount = devices.length;
  if (!fcmEnabled) devices = [];

  if (!subs?.length && devices.length === 0) {
    // Distinguish "no targets at all" from "had native targets but the native
    // path is switched off". Collapsing both into no_subscriptions would make a
    // deliberate kill switch look like a user with no devices, which is exactly
    // the kind of thing that makes a switch's effect unobservable.
    const reason = deviceCount > 0 && !fcmEnabled ? "fcm_disabled" : "no_subscriptions";
    await supabase
      .from("push_delivery_queue")
      .update({ status: "skipped", last_error: reason })
      .eq("notification_id", payload.notification_id ?? "")
      .eq("user_id", payload.user_id);
    return new Response(JSON.stringify({ ok: true, skipped: reason }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }

  // Same-origin RELATIVE route. Never an absolute cross-host URL — see urls.ts
  // for the deep-link bug this replaces.
  const url =
    typeof payload.url === "string" && payload.url.startsWith("/") && isAllowedRoute(payload.url)
      ? payload.url
      : buildNotificationRoute(payload.type, data);

  // Best-effort per-device ledger. Absent until the delivery-ledger migration
  // is applied, and a ledger failure must never prevent a send.
  let ledger: Array<{ id: string; subscription_id: string | null; registration_id: string | null }> = [];
  try {
    await supabase.rpc("ensure_notification_deliveries", {
      p_notification_id: payload.notification_id ?? "",
      p_user_id: payload.user_id,
    });
    const { data: ledgerRows } = await supabase
      .from("notification_deliveries")
      .select("id, subscription_id, registration_id")
      .eq("notification_id", payload.notification_id ?? "");
    ledger = (ledgerRows ?? []) as typeof ledger;
  } catch {
    ledger = [];
  }

  const ackLedger = async (
    kind: "WEB_PUSH" | "FCM",
    targetId: string,
    state: "ACCEPTED" | "RETRY_PENDING" | "FAILED",
    providerStatus: number | null,
    error: string | null
  ) => {
    if (ledger.length === 0) return;
    const row = ledger.find((l) =>
      kind === "WEB_PUSH" ? l.subscription_id === targetId : l.registration_id === targetId
    );
    if (!row) return;
    const { error: rpcError } = await supabase.rpc("complete_notification_delivery", {
      p_id: row.id,
      // The claim token is unknown here because this path does not lease rows;
      // pass null and let the function's token check be bypassed for the
      // non-leased path by matching only when claim_token is null.
      p_claim_token: null,
      p_state: state,
      p_provider_status: providerStatus,
      p_provider_message_id: null,
      p_last_error: error,
      p_next_attempt_at: null,
    });
    if (rpcError) {
      // Ledger bookkeeping is advisory; the queue remains the source of truth.
    }
  };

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

  for (const sub of (subs ?? []) as SubscriptionRow[]) {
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
      await ackLedger("WEB_PUSH", sub.id, "ACCEPTED", 201, null);
    } catch (err) {
      const status = (err as { statusCode?: number })?.statusCode;
      if (status === 404 || status === 410) {
        expired++;
        await supabase.rpc("mark_push_subscription_expired", { p_endpoint: sub.endpoint });
        await ackLedger("WEB_PUSH", sub.id, "FAILED", status ?? null, "subscription_gone");
      } else {
        failed++;
        console.error("push send failed", status, (err as Error)?.message);
        await ackLedger("WEB_PUSH", sub.id, "RETRY_PENDING", status ?? null, "send_failed");
      }
    }
  }

  // ── Native FCM devices ────────────────────────────────────────────────
  // Inert unless credentials are configured (see providers/fcm.ts). Failures
  // here must never affect the Web Push outcome recorded above.
  let fcmSent = 0;
  let fcmFailed = 0;
  let fcmNotConfigured = false;

  if (devices.length > 0) {
    try {
      const results = await dispatchFcm(devices, {
        title,
        body,
        route: url,
        notificationId: payload.notification_id ?? "",
        type: payload.type,
        priority: TYPE_PRIORITY[normalizeType(payload.type)] ?? "normal",
        ttlSeconds: 86_400,
      });

      for (const { id, result } of results) {
        if (result.ok) {
          fcmSent++;
          await ackLedger("FCM", id, "ACCEPTED", result.status, null);
        } else if (result.notConfigured) {
          fcmNotConfigured = true;
        } else {
          fcmFailed++;
          const cls = classifyProviderStatus(result.status);
          if (cls.invalidateDevice) {
            await supabase.rpc("mark_device_registration_expired", {
              p_token_hash: await sha256Hex(devices.find((d) => d.id === id)?.token ?? ""),
            });
            await ackLedger("FCM", id, "FAILED", result.status, "token_gone");
          } else {
            await ackLedger(
              "FCM",
              id,
              cls.retryable ? "RETRY_PENDING" : "FAILED",
              result.status,
              result.error ?? "send_failed"
            );
          }
        }
      }

      // ONE event row for the whole native leg, not one per device. The
      // existing `sent` event is a per-channel acceptance marker that analytics
      // counts; emitting one per device would multiply the metric by device
      // count for no extra truth. Per-device detail belongs in the ledger.
      if (fcmSent > 0) {
        const firstOk = results.find((r) => r.result.ok);
        const platform = devices.find((d) => d.id === firstOk?.id)?.platform;
        await supabase.from("notification_events").insert({
          notification_id: payload.notification_id ?? "",
          user_id: payload.user_id,
          event_type: "sent",
          channel: platform === "IOS" ? "ios" : "android",
        });
      }
    } catch (err) {
      // A throw here would be a bug in the adapter, which is written not to
      // throw. Contain it so the HTTP response still reflects Web Push.
      fcmFailed += devices.length;
      console.error("fcm dispatch error", (err as Error)?.message);
    }
  }

  // Mark queue row outcome
  if (payload.notification_id) {
    if (sent > 0 || fcmSent > 0) {
      await supabase
        .from("push_delivery_queue")
        .update({ status: "sent", sent_at: new Date().toISOString(), last_error: failed > 0 ? `${failed} failed` : null })
        .eq("notification_id", payload.notification_id)
        .eq("user_id", payload.user_id)
        .eq("status", "pending");
    } else if (failed > 0 || fcmFailed > 0) {
      await supabase
        .from("push_delivery_queue")
        .update({ status: "pending", last_error: "send failed, retrying" })
        .eq("notification_id", payload.notification_id)
        .eq("user_id", payload.user_id)
        .eq("status", "pending");
    } else if (fcmNotConfigured) {
      // Native-only recipient with FCM off. Settle the row rather than leaving
      // it pending forever, and say why.
      await supabase
        .from("push_delivery_queue")
        .update({ status: "skipped", last_error: "fcm_not_configured" })
        .eq("notification_id", payload.notification_id)
        .eq("user_id", payload.user_id)
        .eq("status", "pending");
    }
  }

  return new Response(
    JSON.stringify({ ok: true, sent, failed, expired, fcmSent, fcmFailed, fcmNotConfigured }),
    { status: 200, headers: { "Content-Type": "application/json" } }
  );
});
