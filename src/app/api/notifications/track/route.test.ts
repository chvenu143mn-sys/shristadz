import { describe, it, expect, vi, beforeEach } from "vitest";
import { POST } from "./route";

const mocks = vi.hoisted(() => ({
  user: { id: "u1" } as { id: string } | null,
  rpcResult: { error: null } as { error: { message: string } | null },
  rpcCalls: [] as Array<{ fn: string; args: Record<string, unknown> }>,
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: mocks.user } }) },
    rpc: async (fn: string, args: Record<string, unknown>) => {
      mocks.rpcCalls.push({ fn, args });
      return { data: null, error: mocks.rpcResult.error };
    },
  }),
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
  mocks.user = { id: "u1" };
  mocks.rpcResult = { error: null };
  mocks.rpcCalls = [];
});

describe("POST /api/notifications/track", () => {
  it("401s when unauthenticated and never calls the RPC", async () => {
    mocks.user = null;
    const res = await call({ notificationId: "n1", eventType: "shown" });
    expect(res.status).toBe(401);
    expect(mocks.rpcCalls).toHaveLength(0);
  });

  it("400s on invalid JSON", async () => {
    const res = await call("{not json");
    expect(res.status).toBe(400);
  });

  it("400s on a missing notificationId", async () => {
    const res = await call({ eventType: "shown" });
    expect(res.status).toBe(400);
    expect(mocks.rpcCalls).toHaveLength(0);
  });

  it("400s on an event type outside the allowlist", async () => {
    const res = await call({ notificationId: "n1", eventType: "deleted" });
    expect(res.status).toBe(400);
    expect(mocks.rpcCalls).toHaveLength(0);
  });

  it("records an allowed event and returns ok", async () => {
    const res = await call({ notificationId: "n1", eventType: "clicked" });
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ ok: true });
    expect(mocks.rpcCalls[0]).toEqual({
      fn: "record_notification_event",
      args: { p_notification_id: "n1", p_event_type: "clicked" },
    });
  });

  it("caps an over-long id at 64 characters before the RPC", async () => {
    const res = await call({ notificationId: "x".repeat(200), eventType: "shown" });
    expect(res.status).toBe(200);
    expect((mocks.rpcCalls[0].args.p_notification_id as string).length).toBe(64);
  });

  it("404s (not 500) when the notification row no longer exists", async () => {
    // GF-04's like-dedupe deletes the superseded "Notification" row, so a push
    // still in the tray can reference a row that is gone. The RPC raises
    // 'Notification not found' and this must not be reported as a server fault.
    mocks.rpcResult = { error: { message: "Notification not found" } };
    const res = await call({ notificationId: "gone", eventType: "shown" });
    expect(res.status).toBe(404);
  });

  it("returns the SAME 404 for another user's notification, leaking no existence signal", async () => {
    // 'Forbidden' (row exists, not yours) must be indistinguishable from
    // 'Notification not found' (row gone) — otherwise this endpoint tells an
    // authenticated caller which ids are real.
    mocks.rpcResult = { error: { message: "Forbidden" } };
    const res = await call({ notificationId: "someone-elses", eventType: "shown" });
    expect(res.status).toBe(404);
    await expect(res.json()).resolves.toEqual({ error: "Notification not found" });
  });

  it("still 500s on a genuine RPC failure", async () => {
    mocks.rpcResult = { error: { message: "connection terminated unexpectedly" } };
    const res = await call({ notificationId: "n1", eventType: "shown" });
    expect(res.status).toBe(500);
  });
});
