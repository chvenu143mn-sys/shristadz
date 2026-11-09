import { describe, it, expect, vi, beforeEach } from "vitest";
import type { NextRequest } from "next/server";

const h = vi.hoisted(() => {
  type Result = { data?: any; error?: any };
  const state = {
    calls: [] as Array<{ table: string; method: string; args: any[] }>,
    tables: {} as Record<string, Result[]>,
  };
  const dequeue = (table: string): Result => {
    const queue = state.tables[table];
    return queue && queue.length ? queue.shift()! : { data: [], error: null };
  };
  function builder(table: string) {
    const q: any = {};
    for (const m of ["select", "eq", "order", "range", "limit"]) {
      q[m] = (...args: any[]) => {
        state.calls.push({ table, method: m, args });
        return q;
      };
    }
    q.then = (onF: any, onR: any) => Promise.resolve(dequeue(table)).then(onF, onR);
    return q;
  }
  return {
    state,
    admin: { from: (table: string) => builder(table) },
  };
});

vi.mock("@/lib/session", () => ({
  requireAdminWithRateLimit: vi.fn(async () => ({ user: { id: "admin-1" } })),
}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => h.admin }));

import { GET } from "./route";
import { requireAdminWithRateLimit } from "@/lib/session";

function requestWithQuery(qs: string): NextRequest {
  return new Request(`http://localhost/api/notifications/queue${qs ? `?${qs}` : ""}`) as NextRequest;
}

const ROWS = [
  {
    id: "d1", notification_id: "n1", user_id: "u1", kind: "FCM", provider: "fcm",
    state: "ACCEPTED", attempts: 1, last_error: null, provider_status: 200,
    provider_message_id: "m1", accepted_at: "2026-11-08T00:00:00Z",
    created_at: "2026-11-08T00:00:00Z", updated_at: "2026-11-08T00:00:00Z",
    next_attempt_at: null, final_failure_reason: null,
  },
];

function seedBase() {
  h.state.tables = {
    notification_deliveries: [{ data: ROWS, count: 1, error: null }],
    push_delivery_queue: [{ count: 2 }, { count: 0 }, { count: 1 }],
  };
}

describe("GET /api/notifications/queue", () => {
  beforeEach(() => {
    h.state.tables = {};
    h.state.calls = [];
    vi.mocked(requireAdminWithRateLimit).mockResolvedValue({ user: { id: "admin-1" } } as any);
  });

  it("lowercases the provider filter to match stored values (WEB_PUSH -> web-push)", async () => {
    seedBase();
    const res = await GET(requestWithQuery("provider=WEB_PUSH"));
    expect(res.status).toBe(200);
    const eqCalls = h.state.calls.filter((c) => c.method === "eq");
    expect(eqCalls).toContainEqual(expect.objectContaining({ table: "notification_deliveries", args: ["provider", "web-push"] }));
  });

  it("accepts a lowercase provider param too", async () => {
    seedBase();
    await GET(requestWithQuery("provider=fcm"));
    const eqCalls = h.state.calls.filter((c) => c.method === "eq");
    expect(eqCalls).toContainEqual(expect.objectContaining({ args: ["provider", "fcm"] }));
  });

  it("keeps the state filter uppercased (DB stores uppercase states)", async () => {
    seedBase();
    await GET(requestWithQuery("state=pending"));
    const eqCalls = h.state.calls.filter((c) => c.method === "eq");
    expect(eqCalls).toContainEqual(expect.objectContaining({ args: ["state", "PENDING"] }));
  });

  it("applies no provider filter when none is passed", async () => {
    seedBase();
    await GET(requestWithQuery(""));
    const eqCalls = h.state.calls.filter((c) => c.method === "eq");
    expect(eqCalls.every((c) => c.args[0] !== "provider")).toBe(true);
  });

  it("returns mapped deliveries plus backlog counts", async () => {
    seedBase();
    const body = await (await GET(requestWithQuery(""))).json();
    expect(body.deliveries[0]).toMatchObject({
      id: "d1",
      notificationId: "n1",
      provider: "fcm",
      state: "ACCEPTED",
    });
    expect(body.total).toBe(1);
    expect(body.queueBacklog).toBe(2);
    expect(body.queueFailed).toBe(0);
    expect(body.queueDead).toBe(1);
  });

  it("401s without an admin session", async () => {
    vi.mocked(requireAdminWithRateLimit).mockResolvedValueOnce({
      error: new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 }),
    } as any);
    const res = await GET(requestWithQuery(""));
    expect(res.status).toBe(401);
  });
});
