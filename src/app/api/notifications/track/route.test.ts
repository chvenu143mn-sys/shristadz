import { describe, it, expect, vi, beforeEach } from "vitest";
import { POST } from "./route";

const mocks = vi.hoisted(() => {
  type Result = { data?: unknown; error?: { message: string } | null };
  const state = {
    user: { id: "u1" } as { id: string } | null,
    rpcResult: { error: null } as { error: { message: string } | null },
    rpcErrorQueue: [] as Array<{ message: string } | null>,
    rpcCalls: [] as Array<{ fn: string; args: Record<string, unknown> }>,
    tableResults: {} as Record<string, Result[]>,
    updates: [] as Array<{ table: string; set: Record<string, unknown>; eqs: Array<[string, unknown]> }>,
    ledgerSelects: 0,
  };
  const dequeue = (table: string): Result => {
    const queue = state.tableResults[table];
    return queue && queue.length ? queue.shift()! : { data: [], error: null };
  };
  function builder(table: string) {
    const q: any = {};
    const record = { table, eqs: [] as Array<[string, unknown]>, set: null as Record<string, unknown> | null };
    q.select = (cols: string) => {
      if (table === "notification_deliveries") state.ledgerSelects += 1;
      void cols;
      return q;
    };
    q.eq = (c: string, v: unknown) => {
      record.eqs.push([c, v]);
      return q;
    };
    q.limit = async () => dequeue(table);
    q.update = (set: Record<string, unknown>) => {
      record.set = set;
      return q;
    };
    q.then = (onF: any, onR: any) => {
      if (record.set) state.updates.push({ table, set: record.set, eqs: record.eqs });
      return Promise.resolve(dequeue(table)).then(onF, onR);
    };
    return q;
  }
  return {
    state,
    client: {
      auth: { getUser: async () => ({ data: { user: state.user } }) },
      rpc: async (fn: string, args: Record<string, unknown>) => {
        state.rpcCalls.push({ fn, args });
        if (state.rpcErrorQueue.length) {
          return { data: null, error: state.rpcErrorQueue.shift()! };
        }
        return { data: null, error: state.rpcResult.error };
      },
      from: (table: string) => builder(table),
    },
  };
});

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => mocks.client,
}));

vi.mock("@/lib/rate-limit", () => ({
  ipKey: () => "ip",
  rateLimit: async () => ({ ok: true }),
  rateLimitedResponse: () => new Response("limited", { status: 429 }),
}));

function call(body: unknown) {
  return POST(
    new Request("http://localhost/api/notifications/track", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    })
  );
}

beforeEach(() => {
  mocks.state.user = { id: "u1" };
  mocks.state.rpcResult = { error: null };
  mocks.state.rpcErrorQueue = [];
  mocks.state.rpcCalls = [];
  mocks.state.tableResults = {};
  mocks.state.updates = [];
  mocks.state.ledgerSelects = 0;
});

describe("POST /api/notifications/track", () => {
  it("401s when unauthenticated and never calls the RPC", async () => {
    mocks.state.user = null;
    const res = await call({ notificationId: "n1", eventType: "shown" });
    expect(res.status).toBe(401);
    expect(mocks.state.rpcCalls).toHaveLength(0);
  });

  it("400s on invalid JSON", async () => {
    const res = await call("{not json");
    expect(res.status).toBe(400);
  });

  it("400s on a missing notificationId", async () => {
    const res = await call({ eventType: "shown" });
    expect(res.status).toBe(400);
    expect(mocks.state.rpcCalls).toHaveLength(0);
  });

  it("400s on an event type outside the allowlist", async () => {
    const res = await call({ notificationId: "n1", eventType: "deleted" });
    expect(res.status).toBe(400);
    expect(mocks.state.rpcCalls).toHaveLength(0);
  });

  it("records an allowed event and returns ok", async () => {
    const res = await call({ notificationId: "n1", eventType: "clicked" });
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ ok: true });
    expect(mocks.state.rpcCalls[0]).toEqual({
      fn: "record_notification_event",
      args: { p_notification_id: "n1", p_event_type: "clicked" },
    });
  });

  it("caps an over-long id at 64 characters before the RPC", async () => {
    const res = await call({ notificationId: "x".repeat(200), eventType: "shown" });
    expect(res.status).toBe(200);
    expect((mocks.state.rpcCalls[0].args.p_notification_id as string).length).toBe(64);
  });

  it("404s (not 500) when the notification row no longer exists", async () => {
    // GF-04's like-dedupe deletes the superseded "Notification" row, so a push
    // still in the tray can reference a row that is gone. The RPC raises
    // 'Notification not found' and this must not be reported as a server fault.
    mocks.state.rpcResult = { error: { message: "Notification not found" } };
    const res = await call({ notificationId: "gone", eventType: "shown" });
    expect(res.status).toBe(404);
    expect(mocks.state.ledgerSelects).toBe(0);
  });

  it("returns the SAME 404 for another user's notification, leaking no existence signal", async () => {
    // 'Forbidden' (row exists, not yours) must be indistinguishable from
    // 'Notification not found' (row gone) — otherwise this endpoint tells an
    // authenticated caller which ids are real.
    mocks.state.rpcResult = { error: { message: "Forbidden" } };
    const res = await call({ notificationId: "someone-elses", eventType: "shown" });
    expect(res.status).toBe(404);
    await expect(res.json()).resolves.toMatchObject({ error: "Notification not found" });
  });

  it("still 500s on a genuine RPC failure", async () => {
    mocks.state.rpcResult = { error: { message: "connection terminated unexpectedly" } };
    const res = await call({ notificationId: "n1", eventType: "shown" });
    expect(res.status).toBe(500);
  });

  it("stamps clicked_at via the engagement RPC for clicked events", async () => {
    const res = await call({ notificationId: "n1", eventType: "clicked" });
    expect(res.status).toBe(200);
    expect(mocks.state.rpcCalls[1]).toEqual({
      fn: "touch_notification_delivery_engagement",
      args: { p_notification_id: "n1", p_user_id: "u1", p_event_type: "clicked" },
    });
    expect(mocks.state.updates).toHaveLength(0);
  });

  it("stamps opened_at via the engagement RPC for opened events", async () => {
    const res = await call({ notificationId: "n1", eventType: "opened" });
    expect(res.status).toBe(200);
    expect(mocks.state.rpcCalls[1]).toEqual({
      fn: "touch_notification_delivery_engagement",
      args: { p_notification_id: "n1", p_user_id: "u1", p_event_type: "opened" },
    });
  });

  it("never touches the ledger for shown/dismissed events", async () => {
    const res = await call({ notificationId: "n1", eventType: "shown" });
    expect(res.status).toBe(200);
    expect(mocks.state.rpcCalls).toHaveLength(1);
    expect(mocks.state.updates).toHaveLength(0);
  });

  it("still calls the engagement RPC for opened events without delivery rows (guard lives in SQL)", async () => {
    const res = await call({ notificationId: "n1", eventType: "opened" });
    expect(res.status).toBe(200);
    expect(mocks.state.rpcCalls[1].fn).toBe("touch_notification_delivery_engagement");
  });

  it("still returns ok when the ledger stamp fails (event already recorded)", async () => {
    mocks.state.rpcErrorQueue = [null, { message: "ledger write failed" }];
    const res = await call({ notificationId: "n1", eventType: "clicked" });
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ ok: true });
  });
});
