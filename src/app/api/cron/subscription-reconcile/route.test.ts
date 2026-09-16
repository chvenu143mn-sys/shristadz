import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { GET } from "./route";

const SECRET = "cron_secret_test";

const mocks = vi.hoisted(() => ({
  rpcCalls: [] as string[],
  reconcileResult: { checked: 0, expired: 0 } as unknown,
  reconcileError: null as unknown,
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    rpc: async (fn: string) => {
      mocks.rpcCalls.push(fn);
      if (fn === "reconcile_subscriptions") {
        if (mocks.reconcileError) return { data: null, error: mocks.reconcileError };
        return { data: mocks.reconcileResult, error: null };
      }
      return { data: { overdueStillActive: 0, unresolvedWebhooks: 0 }, error: null };
    },
  }),
}));

vi.mock("@/lib/security-log", () => ({
  logSecurityEvent: async () => {},
}));

function call(auth?: string) {
  return GET(
    new Request("http://localhost/api/cron/subscription-reconcile", {
      headers: auth ? { authorization: auth } : {},
    })
  );
}

beforeEach(() => {
  mocks.rpcCalls = [];
  mocks.reconcileResult = { checked: 0, expired: 0 };
  mocks.reconcileError = null;
  process.env.CRON_SECRET = SECRET;
});

afterEach(() => {
  delete process.env.CRON_SECRET;
});

describe("GET /api/cron/subscription-reconcile", () => {
  it("401s without a bearer token and never runs reconciliation", async () => {
    const res = await call();
    expect(res.status).toBe(401);
    expect(mocks.rpcCalls).toHaveLength(0);
  });

  it("401s on a wrong token", async () => {
    const res = await call("Bearer wrong");
    expect(res.status).toBe(401);
    expect(mocks.rpcCalls).toHaveLength(0);
  });

  it("401s when CRON_SECRET is unset (fails closed)", async () => {
    delete process.env.CRON_SECRET;
    const res = await call(`Bearer ${SECRET}`);
    expect(res.status).toBe(401);
    expect(mocks.rpcCalls).toHaveLength(0);
  });

  it("runs the sweep and reports before/after consistency on a valid token", async () => {
    mocks.reconcileResult = { checked: 3, expired: 2 };
    const res = await call(`Bearer ${SECRET}`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.result).toEqual({ checked: 3, expired: 2 });
    expect(mocks.rpcCalls).toContain("reconcile_subscriptions");
    expect(mocks.rpcCalls.filter((f) => f === "subscription_consistency_report")).toHaveLength(2);
  });

  it("500s and surfaces the failure when reconciliation errors", async () => {
    mocks.reconcileError = new Error("boom");
    const res = await call(`Bearer ${SECRET}`);
    expect(res.status).toBe(500);
  });
});
