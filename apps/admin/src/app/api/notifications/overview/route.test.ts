import { describe, it, expect, vi, beforeEach } from "vitest";
import type { NextRequest } from "next/server";

const h = vi.hoisted(() => {
  type Result = { data?: any; error?: any };
  const state = {
    tables: {} as Record<string, Result[]>,
    rpcResults: [] as Result[],
  };
  const dequeue = (table: string): Result => {
    const queue = state.tables[table];
    return queue && queue.length ? queue.shift()! : { data: [], error: null };
  };
  function builder(table: string) {
    const q: any = {};
    for (const m of ["select", "eq", "gte", "gt", "order", "limit", "range"]) {
      q[m] = () => q;
    }
    q.maybeSingle = async () => dequeue(table);
    q.single = async () => dequeue(table);
    q.then = (onF: any, onR: any) => Promise.resolve(dequeue(table)).then(onF, onR);
    return q;
  }
  return {
    state,
    admin: {
      from: (table: string) => builder(table),
      rpc: async () => h.state.rpcResults.shift() ?? { data: null, error: null },
    },
  };
});

vi.mock("@/lib/session", () => ({
  requireAdminWithRateLimit: vi.fn(async () => ({ user: { id: "admin-1" } })),
}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => h.admin }));

import { GET } from "./route";
import { requireAdminWithRateLimit } from "@/lib/session";

function requestWithQuery(qs: string): NextRequest {
  return new Request(`http://localhost/api/notifications/overview${qs ? `?${qs}` : ""}`) as NextRequest;
}

function seedCounts() {
  h.state.tables = {
    Notification: [{ count: 10 }, { count: 2 }],
    push_delivery_queue: [{ data: [{ status: "pending", count: 3 }, { status: "sent", count: 8 }], error: null }],
    notification_deliveries: [
      { data: [{ state: "ACCEPTED", count: 4 }, { state: "FAILED", count: 1 }], error: null },
      { count: 1 },
    ],
    push_subscriptions: [{ count: 7 }],
    device_registrations: [
      { data: [{ platform: "ANDROID", status: "active", count: 2 }, { platform: "IOS", status: "active", count: 1 }], error: null },
    ],
    app_setting: [{ data: { value: "true" }, error: null }],
  };
}

describe("GET /api/notifications/overview", () => {
  beforeEach(() => {
    h.state.tables = {};
    h.state.rpcResults = [];
    vi.mocked(requireAdminWithRateLimit).mockResolvedValue({ user: { id: "admin-1" } } as any);
  });

  it("maps the nested provider-health RPC into the flat booleans the page reads", async () => {
    seedCounts();
    h.state.rpcResults = [{
      data: {
        webPush: { vapidConfigured: true, dispatchUrlConfigured: true, dispatchSecretConfigured: true, healthy: true },
        nativeFcm: { enabled: true, projectConfigured: true, credentialsLocation: "edge-function-secrets", healthy: true },
        activeSubscriptions: 7,
        activeDevices: 3,
        checkedAt: "2026-11-08T00:00:00Z",
      },
      error: null,
    }];
    const res = await GET(requestWithQuery(""));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.provider).toMatchObject({
      fcmConfigured: true,
      fcmEnabled: true,
      webPushConfigured: true,
    });
    expect(body.provider.rawHealth.nativeFcm.enabled).toBe(true);
    expect(body.queue.pending).toBe(3);
    expect(body.notifications).toEqual({ total: 10, last24h: 2 });
  });

  it("reports fcmConfigured=false when the project id is missing even if enabled", async () => {
    seedCounts();
    h.state.rpcResults = [{
      data: {
        webPush: { healthy: false },
        nativeFcm: { enabled: true, projectConfigured: false, healthy: false },
      },
      error: null,
    }];
    const body = await (await GET(requestWithQuery(""))).json();
    expect(body.provider.fcmConfigured).toBe(false);
    expect(body.provider.fcmEnabled).toBe(true);
    expect(body.provider.webPushConfigured).toBe(false);
  });

  it("falls back to the app_setting toggle when the health RPC fails", async () => {
    seedCounts();
    h.state.rpcResults = [{ data: null, error: { message: "rpc down" } }];
    const body = await (await GET(requestWithQuery(""))).json();
    expect(body.provider).toEqual({ fcmConfigured: true, fcmEnabled: true, webPushConfigured: false });
  });

  it("falls back with web push unknown when the RPC fails and the toggle is off", async () => {
    h.state.tables = {
      Notification: [{ count: 0 }, { count: 0 }],
      push_delivery_queue: [{ data: [], error: null }],
      notification_deliveries: [{ data: [], error: null }, { count: 0 }],
      push_subscriptions: [{ count: 0 }],
      device_registrations: [{ data: [], error: null }],
      app_setting: [{ data: { value: "false" }, error: null }],
    };
    h.state.rpcResults = [{ data: null, error: { message: "rpc down" } }];
    const body = await (await GET(requestWithQuery(""))).json();
    expect(body.provider).toEqual({ fcmConfigured: false, fcmEnabled: false, webPushConfigured: false });
  });

  it("401s without an admin session", async () => {
    vi.mocked(requireAdminWithRateLimit).mockResolvedValueOnce({
      error: new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 }),
    } as any);
    const res = await GET(requestWithQuery(""));
    expect(res.status).toBe(401);
  });
});
