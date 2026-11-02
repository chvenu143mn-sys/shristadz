/**
 * Branch coverage for the `send-push` handler.
 *
 * Executes the REAL `supabase/functions/send-push/index.ts` end-to-end with:
 *   - remote imports stubbed (see stubs/*.ts)
 *   - the FCM adapter stubbed (see stubs/fcm.ts - the real adapter has its own
 *     gate in `src/lib/notifications/fcm-adapter.test.ts`)
 *   - a recording Supabase client (see recording-client.ts)
 *
 * Coverage map:
 *   - 400 bad JSON / missing user_id / missing type      -> request parsing
 *   - service-role + rotating-secret auth                -> auth gate
 *   - VAPID-not-configured 500                           -> config gate
 *   - notification_missing (Notification row gone)       -> queue settle
 *   - preference_off                                     -> preference gate
 *   - no_subscriptions / fcm_disabled (no targets)       -> target gate
 *   - 404/410 expiry + queue sent                        -> web sub loop
 *   - non-4xx failure -> retry (queue pending)           -> web sub loop retry
 *   - fcm_not_configured (native devices, native off)  -> queue settle
 *   - fcm delivery + ackLedger                          -> native leg
 *   - route resolution (body url vs builder fallback)   -> deep-link
 */
import { beforeEach, describe, expect, it } from "vitest";

import { makeRecorder, type Script } from "./recording-client.ts";

import "../../supabase/functions/send-push/index.ts";

type Handler = (req: Request) => Promise<Response>;

function handler(): Handler {
  const h = (globalThis as Record<string, unknown>).__edgeHandler as Handler | undefined;
  if (!h) throw new Error("send-push did not register a handler");
  return h;
}

const SR = { Authorization: "Bearer stub-service-role-key" };

function sentCalls(): unknown[] {
  return ((globalThis as Record<string, unknown>).__webpushCalls ??
    []) as unknown[];
}

/**
 * Install a recording client for the next request(s).
 *
 * SERVICE-ROLE callers never read `push_dispatch_secret` (the `isServiceRole`
 * check short-circuits), so the only `app_setting` read is the VAPID/fcm list
 * at handler line 96. With the dispatch secret in play, that read happens too.
 */
function install(script: Script) {
  const rec = makeRecorder(script);
  (globalThis as Record<string, unknown>).__supabaseFactory = () => rec.client;
  return rec;
}

async function post(body: unknown, headers: Record<string, string> = SR): Promise<{ res: Response; json: () => Promise<unknown> }> {
  const res = await handler()(
    new Request("https://edge.invalid/send-push", {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
    })
  );
  return { res, json: async () => res.json() };
}

/**
 * app_setting answer used by every happy path: VAPID keys present, FCM off.
 * The handler does ONE `.in("key", [...])` select for app_setting on every
 * service-role request (the dispatch-secret lookup is skipped).
 */
function vapidOnFcmOff(): Script {
  return {
    "select:app_setting": {
      data: [
        { key: "vapid_public_key", value: "pub" },
        { key: "vapid_private_key", value: "priv" },
        { key: "vapid_subject", value: "mailto:test@getnayi.com" },
        { key: "fcm_enabled", value: "false" },
      ],
      error: null,
    },
    // Default: a Notification row DOES exist for any notification_id, so the
    // handler resolves type/title from it. Tests that want the "row gone" case
    // override this to `{ data: null }`.
    "select:Notification": {
      data: { id: "n1", type: "LIKE", title: "t", body: "b", data: {} },
      error: null,
    },
  };
}

beforeEach(() => {
  delete (globalThis as Record<string, unknown>).__supabaseFactory;
  delete (globalThis as Record<string, unknown>).__fcmFactory;
  (globalThis as Record<string, unknown>).__webpushCalls = [];
  (globalThis as Record<string, unknown>).__webpushScript = undefined;
});

describe("send-push handler: request parsing", () => {
  it("405s non-POST", async () => {
    install(vapidOnFcmOff());
    const res = await handler()(new Request("https://edge.invalid/send-push", { method: "GET" }));
    expect(res.status).toBe(405);
  });

  it("401s without Authorization", async () => {
    const rec = install(vapidOnFcmOff());
    const { res } = await post({ user_id: "u1" }, {});
    expect(res.status).toBe(401);
    expect(rec.statements).toHaveLength(0);
  });

  it("400s on non-JSON body", async () => {
    // Service-role auth short-circuits, so the VAPID read succeeds and the
    // failure is the body parse itself.
    const rec = install(vapidOnFcmOff());
    const { res } = await post("not json");
    expect(res.status).toBe(400);
    // It did get past auth (app_setting was read for VAPID keys).
    expect(rec.harness.forTable("app_setting").length).toBeGreaterThan(0);
  });

  it("400s on missing user_id", async () => {
    const rec = install(vapidOnFcmOff());
    const { res } = await post({ type: "LIKE" });
    expect(res.status).toBe(400);
  });
});

describe("send-push handler: auth gate", () => {
  it("accepts the service-role key and skips the dispatch-secret read", async () => {
    const rec = install({
      ...vapidOnFcmOff(),
      "rpc:get_user_notification_preferences": { data: { likes: false }, error: null },
    });
    const { res } = await post({ notification_id: "n1", user_id: "u1", type: "LIKE" });
    expect(res.status).toBe(200);
    const appSettingReads = rec.statements.filter((s) => s.op === "select" && s.table === "app_setting");
    expect(appSettingReads).toHaveLength(1); // only the VAPID list
  });

  it("accepts the rotating dispatch secret from app_setting", async () => {
    install({
      // secret read (maybeSingle) then vapid read (.in)
      "select:app_setting": [
        { data: { value: "rotating-secret" }, error: null },
        {
          data: [
            { key: "vapid_public_key", value: "pub" },
            { key: "vapid_private_key", value: "priv" },
            { key: "vapid_subject", value: "mailto:test@getnayi.com" },
            { key: "fcm_enabled", value: "false" },
          ],
          error: null,
        },
      ],
      "rpc:get_user_notification_preferences": { data: { likes: false }, error: null },
    });
    const { res } = await post(
      { notification_id: "n1", user_id: "u1", type: "LIKE" },
      { Authorization: "Bearer rotating-secret" }
    );
    expect(res.status).toBe(200);
  });

  it("403s a wrong bearer and reads the dispatch secret once", async () => {
    const rec = install({
      "select:app_setting": { data: { value: "rotating-secret" }, error: null },
    });
    const { res } = await post({ user_id: "u1", type: "LIKE" }, { Authorization: "Bearer nope" });
    expect(res.status).toBe(403);
    const secretReads = rec.statements.filter(
      (s) => s.op === "select" && s.table === "app_setting" && (s.filters as Record<string, unknown>).key === "push_dispatch_secret"
    );
    expect(secretReads).toHaveLength(1);
  });
});

describe("send-push handler: config + preference gates", () => {
  it("500s when VAPID keys are absent", async () => {
    install({
      "select:app_setting": { data: [{ key: "fcm_enabled", value: "false" }], error: null },
    });
    const { res } = await post({ user_id: "u1", type: "LIKE" });
    expect(res.status).toBe(500);
  });

  it("settles the queue as skipped preference_off without sending", async () => {
    const rec = install({
      ...vapidOnFcmOff(),
      "rpc:get_user_notification_preferences": { data: { likes: false }, error: null },
    });
    const { res, json } = await post({ notification_id: "n1", user_id: "u1", type: "LIKE" });
    expect(res.status).toBe(200);
    expect((await json() as { skipped: string }).skipped).toBe("preference_off");
    expect(sentCalls()).toHaveLength(0);

    const qUpdate = rec.harness.updateTo("push_delivery_queue");
    expect(qUpdate.payload).toMatchObject({ status: "skipped", last_error: "preference_off" });
  });
});

describe("send-push handler: target gate", () => {
  it("settles fcm_disabled when there are no web subs but native devices exist and FCM is off", async () => {
    const rec = install({
      ...vapidOnFcmOff(),
      "rpc:get_user_notification_preferences": { data: { likes: true }, error: null },
      "rpc:get_user_push_subscriptions": { data: [], error: null },
      "rpc:get_user_device_registrations": {
        data: [{ id: "d1", token: "t", platform: "ANDROID" }],
        error: null,
      },
    });
    const { res, json } = await post({ notification_id: "n1", user_id: "u1", type: "LIKE" });
    expect(res.status).toBe(200);
    expect((await json() as { skipped: string }).skipped).toBe("fcm_disabled");
    expect(rec.harness.forRpc("get_user_push_subscriptions")).toHaveLength(1);
  });

  it("settles no_subscriptions when there are no targets at all", async () => {
    const rec = install({
      ...vapidOnFcmOff(),
      "rpc:get_user_notification_preferences": { data: { likes: true }, error: null },
      "rpc:get_user_push_subscriptions": { data: [], error: null },
    });
    const { res, json } = await post({ notification_id: "n1", user_id: "u1", type: "LIKE" });
    expect(res.status).toBe(200);
    expect((await json() as { skipped: string }).skipped).toBe("no_subscriptions");
  });
});

describe("send-push handler: notification_missing", () => {
  it("settles the queue as skipped notification_missing when the Notification row is gone", async () => {
    const rec = install({
      ...vapidOnFcmOff(),
      "rpc:get_user_notification_preferences": { data: { likes: true }, error: null },
      "select:Notification": { data: null, error: null },
    });
    const { res, json } = await post({ notification_id: "n-gone", user_id: "u1", type: "LIKE" });
    expect(res.status).toBe(200);
    expect((await json() as { skipped: string }).skipped).toBe("notification_missing");
    expect(sentCalls()).toHaveLength(0);

    const qUpdate = rec.harness.updateTo("push_delivery_queue");
    expect(qUpdate.payload).toMatchObject({ status: "skipped", last_error: "notification_missing" });
  });
});

describe("send-push handler: web sub loop", () => {
  const SUB = { id: "s1", endpoint: "https://fcm.googleapis.com/fcm/send/s1", p256dh: "k", auth_key: "a" };

  it("succeeds, records a 'sent' event, acks the ledger, and settles the queue", async () => {
    const rec = install({
      ...vapidOnFcmOff(),
      "rpc:get_user_notification_preferences": { data: { likes: true }, error: null },
      "rpc:get_user_push_subscriptions": { data: [SUB], error: null },
      "rpc:ensure_notification_deliveries": { data: null, error: null },
      "select:notification_deliveries": {
        data: [{ id: "ld1", subscription_id: "s1", registration_id: null }],
        error: null,
      },
      "rpc:complete_notification_delivery": { data: null, error: null },
    });
    const { res, json } = await post({ notification_id: "n1", user_id: "u1", type: "LIKE", data: { videoId: "v9" } });
    expect(res.status).toBe(200);

    const body = await json() as Record<string, unknown>;
    expect(body.sent).toBe(1);
    expect(body.failed).toBe(0);

    expect(sentCalls()).toHaveLength(1);
    const inserted = rec.harness.forTable("notification_events").filter((s) => s.op === "insert");
    expect(inserted).toHaveLength(1);
    expect(inserted[0].payload).toMatchObject({ channel: "web", event_type: "sent" });

    const acked = rec.harness.forRpc("complete_notification_delivery");
    expect(acked).toHaveLength(1);
    expect(acked[0].args).toMatchObject({ p_state: "ACCEPTED", p_provider_status: 201 });

    const qUpdate = rec.harness.updateTo("push_delivery_queue");
    expect(qUpdate.payload).toMatchObject({ status: "sent", last_error: null });
  });

  it("marks a 410 subscription as expired and acks FAILED", async () => {
    const rec = install({
      ...vapidOnFcmOff(),
      "rpc:get_user_notification_preferences": { data: { likes: true }, error: null },
      "rpc:get_user_push_subscriptions": { data: [SUB], error: null },
      "rpc:ensure_notification_deliveries": { data: null, error: null },
      "select:notification_deliveries": {
        data: [{ id: "ld1", subscription_id: "s1", registration_id: null }],
        error: null,
      },
      "rpc:mark_push_subscription_expired": { data: null, error: null },
      "rpc:complete_notification_delivery": { data: null, error: null },
    });

    (globalThis as Record<string, unknown>).__webpushScript = () => {
      const err: Error & { statusCode?: number } = new Error("Gone");
      err.statusCode = 410;
      throw err;
    };

    const { res, json } = await post({ notification_id: "n1", user_id: "u1", type: "LIKE" });
    expect(res.status).toBe(200);
    const body = await json() as Record<string, unknown>;
    expect(body.expired).toBe(1);
    expect(body.sent).toBe(0);

    expect(rec.harness.forRpc("mark_push_subscription_expired")).toHaveLength(1);
    const acked = rec.harness.forRpc("complete_notification_delivery");
    expect(acked).toHaveLength(1);
    expect(acked[0].args).toMatchObject({ p_state: "FAILED", p_provider_status: 410, p_last_error: "subscription_gone" });
  });

  it("keeps a 5xx failure as retry_pending and settles the queue to pending", async () => {
    const rec = install({
      ...vapidOnFcmOff(),
      "rpc:get_user_notification_preferences": { data: { likes: true }, error: null },
      "rpc:get_user_push_subscriptions": { data: [SUB], error: null },
      "rpc:ensure_notification_deliveries": { data: null, error: null },
      "select:notification_deliveries": {
        data: [{ id: "ld1", subscription_id: "s1", registration_id: null }],
        error: null,
      },
      "rpc:complete_notification_delivery": { data: null, error: null },
    });

    (globalThis as Record<string, unknown>).__webpushScript = () => {
      const err: Error & { statusCode?: number } = new Error("Server error");
      err.statusCode = 500;
      throw err;
    };

    const { res, json } = await post({ notification_id: "n1", user_id: "u1", type: "LIKE" });
    expect(res.status).toBe(200);
    const body = await json() as Record<string, unknown>;
    expect(body.failed).toBe(1);

    expect(rec.harness.forRpc("mark_push_subscription_expired")).toHaveLength(0);
    const acked = rec.harness.forRpc("complete_notification_delivery");
    expect(acked).toHaveLength(1);
    expect(acked[0].args).toMatchObject({ p_state: "RETRY_PENDING" });

    const qUpdate = rec.harness.updateTo("push_delivery_queue");
    expect(qUpdate.payload).toMatchObject({ status: "pending", last_error: "send failed, retrying" });
  });

  it("marks the queue SENT with a failure count when one sub succeeds and another fails", async () => {
    const ok = { id: "s-ok", endpoint: "https://fcm.googleapis.com/fcm/send/ok", p256dh: "k", auth_key: "a" };
    const bad = { id: "s-bad", endpoint: "https://fcm.googleapis.com/fcm/send/bad", p256dh: "k", auth_key: "a" };
    const rec = install({
      ...vapidOnFcmOff(),
      "rpc:get_user_notification_preferences": { data: { likes: true }, error: null },
      "rpc:get_user_push_subscriptions": { data: [ok, bad], error: null },
      "rpc:ensure_notification_deliveries": { data: null, error: null },
      "select:notification_deliveries": { data: [], error: null },
      "rpc:complete_notification_delivery": { data: null, error: null },
    });

    (globalThis as Record<string, unknown>).__webpushScript = (call: { subscription: { endpoint: string } }) => {
      if (call.subscription.endpoint.endsWith("/bad")) {
        const err: Error & { statusCode?: number } = new Error("Server error");
        err.statusCode = 500;
        throw err;
      }
    };

    const { res, json } = await post({ notification_id: "n1", user_id: "u1", type: "LIKE" });
    expect(res.status).toBe(200);
    const body = await json() as Record<string, unknown>;
    expect(body.sent).toBe(1);
    expect(body.failed).toBe(1);

    // sent > 0 wins, but the partial failure is recorded in last_error.
    const qUpdate = rec.harness.updateTo("push_delivery_queue");
    expect(qUpdate.payload).toMatchObject({ status: "sent", last_error: "1 failed" });
  });
});

describe("send-push handler: native FCM leg", () => {
  it("settles fcm_not_configured when devices exist but FCM is off (no factory installed)", async () => {
    const rec = install({
      ...vapidOnFcmOff(),
      // fcm_enabled=true so devices are retained and dispatchFcm is called,
      // but NO __fcmFactory => the stub reports every device as not-configured.
      "select:app_setting": {
        data: [
          { key: "vapid_public_key", value: "pub" },
          { key: "vapid_private_key", value: "priv" },
          { key: "vapid_subject", value: "mailto:test@getnayi.com" },
          { key: "fcm_enabled", value: "true" },
        ],
        error: null,
      },
      "rpc:get_user_notification_preferences": { data: { likes: true }, error: null },
      "rpc:get_user_push_subscriptions": { data: [], error: null },
      "rpc:get_user_device_registrations": {
        data: [{ id: "d1", token: "t", platform: "ANDROID" }],
        error: null,
      },
    });
    const { res, json } = await post({ notification_id: "n1", user_id: "u1", type: "LIKE" });
    expect(res.status).toBe(200);
    const body = await json() as Record<string, unknown>;
    expect(body.fcmNotConfigured).toBe(true);

    const qUpdate = rec.harness.updateTo("push_delivery_queue");
    expect(qUpdate.payload).toMatchObject({ status: "skipped", last_error: "fcm_not_configured" });
  });

  it("delivers via FCM when configured and acks the ledger as ACCEPTED", async () => {
    const rec = install({
      ...vapidOnFcmOff(),
      "select:app_setting": {
        data: [
          { key: "vapid_public_key", value: "pub" },
          { key: "vapid_private_key", value: "priv" },
          { key: "vapid_subject", value: "mailto:test@getnayi.com" },
          { key: "fcm_enabled", value: "true" },
        ],
        error: null,
      },
      "rpc:get_user_notification_preferences": { data: { likes: true }, error: null },
      "rpc:get_user_push_subscriptions": { data: [], error: null },
      "rpc:get_user_device_registrations": {
        data: [{ id: "d1", token: "tok", platform: "ANDROID" }],
        error: null,
      },
      "rpc:ensure_notification_deliveries": { data: null, error: null },
      "select:notification_deliveries": {
        data: [{ id: "ld1", subscription_id: null, registration_id: "d1" }],
        error: null,
      },
      "rpc:complete_notification_delivery": { data: null, error: null },
    });

    (globalThis as Record<string, unknown>).__fcmFactory = () => [{
      id: "d1",
      result: { ok: true, status: 200, messageId: "msg-1" },
    }];

    const { res, json } = await post({ notification_id: "n1", user_id: "u1", type: "LIKE" });
    expect(res.status).toBe(200);
    const body = await json() as Record<string, unknown>;
    expect(body.fcmSent).toBe(1);

    const acked = rec.harness.forRpc("complete_notification_delivery");
    expect(acked).toHaveLength(1);
    expect(acked[0].args).toMatchObject({ p_state: "ACCEPTED", p_provider_status: 200 });

    const inserted = rec.harness.forTable("notification_events").filter((s) => s.op === "insert");
    expect(inserted).toHaveLength(1);
    expect(inserted[0].payload).toMatchObject({ channel: "android" });
  });

  it("invalidates a 410 FCM device token", async () => {
    const rec = install({
      ...vapidOnFcmOff(),
      "select:app_setting": {
        data: [
          { key: "vapid_public_key", value: "pub" },
          { key: "vapid_private_key", value: "priv" },
          { key: "vapid_subject", value: "mailto:test@getnayi.com" },
          { key: "fcm_enabled", value: "true" },
        ],
        error: null,
      },
      "rpc:get_user_notification_preferences": { data: { likes: true }, error: null },
      "rpc:get_user_push_subscriptions": { data: [], error: null },
      "rpc:get_user_device_registrations": {
        data: [{ id: "d1", token: "tok", platform: "ANDROID" }],
        error: null,
      },
      "rpc:mark_device_registration_expired": { data: null, error: null },
    });

    (globalThis as Record<string, unknown>).__fcmFactory = () => [{
      id: "d1",
      result: { ok: false, status: 410, notConfigured: false, error: "Unavailable" },
    }];

    const { res, json } = await post({ notification_id: "n1", user_id: "u1", type: "LIKE" });
    expect(res.status).toBe(200);
    expect((await json() as { fcmFailed: number }).fcmFailed).toBe(1);
    expect(rec.harness.forRpc("mark_device_registration_expired")).toHaveLength(1);
  });
});

describe("send-push handler: route resolution", () => {
  const SUB = { id: "s1", endpoint: "https://fcm.googleapis.com/fcm/send/s1", p256dh: "k", auth_key: "a" };

  /** A Notification row whose `data` carries the videoId the builder needs. */
  function withVideoData(videoId: string): Script {
    return {
      ...vapidOnFcmOff(),
      "select:Notification": {
        data: { id: "n1", type: "LIKE", title: "t", body: "b", data: { videoId } },
        error: null,
      },
      "rpc:get_user_notification_preferences": { data: { likes: true }, error: null },
      "rpc:get_user_push_subscriptions": { data: [SUB], error: null },
      "rpc:ensure_notification_deliveries": { data: null, error: null },
      "select:notification_deliveries": { data: [], error: null },
      "rpc:complete_notification_delivery": { data: null, error: null },
    };
  }

  function routeScript(): Script {
    return {
      ...vapidOnFcmOff(),
      "rpc:get_user_notification_preferences": { data: { likes: true }, error: null },
      "rpc:get_user_push_subscriptions": { data: [SUB], error: null },
      "rpc:ensure_notification_deliveries": { data: null, error: null },
      "select:notification_deliveries": { data: [], error: null },
      "rpc:complete_notification_delivery": { data: null, error: null },
    };
  }

  it("uses a valid body url when one is supplied", async () => {
    install(routeScript());
    await post({ notification_id: "n1", user_id: "u1", type: "LIKE", url: "/video/v9" });
    const sent = sentCalls();
    expect(JSON.parse((sent[0] as { payload: string }).payload).url).toBe("/video/v9");
  });

  it("falls back to the route builder for unknown types", async () => {
    install(routeScript());
    await post({ notification_id: "n1", user_id: "u1", type: "WHATEVER" });
    const sent = sentCalls();
    expect(JSON.parse((sent[0] as { payload: string }).payload).url).toBe("/activity");
  });

  it("builds /video/:id for a LIKE with data.videoId resolved from the Notification row", async () => {
    install(withVideoData("v9"));
    await post({ notification_id: "n1", user_id: "u1", type: "LIKE" });
    const sent = sentCalls();
    expect(JSON.parse((sent[0] as { payload: string }).payload).url).toBe("/video/v9");
  });
});

