import { describe, it, expect, vi, beforeEach } from "vitest";
import type { NextRequest } from "next/server";
import { GET } from "./route";

const mocks = vi.hoisted(() => {
  const state = {
    user: { id: "brand-1" } as { id: string } | null,
    role: "BRAND" as string | null,
    rpcResult: { data: { totals: {} }, error: null } as {
      data: unknown;
      error: { message: string } | null;
    },
    rpcCalls: [] as Array<{ fn: string; args: Record<string, unknown> }>,
  };
  return {
    state,
    client: {
      auth: {
        getUser: async () => ({ data: { user: state.user } }),
      },
      from: (table: string) => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () =>
              state.role === null
                ? { data: null, error: { message: "no row" } }
                : { data: { role: state.role }, error: null },
          }),
        }),
      }),
      rpc: async (fn: string, args: Record<string, unknown>) => {
        state.rpcCalls.push({ fn, args });
        return state.rpcResult;
      },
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

function call(q = "") {
  return GET(
    new Request(`http://localhost/api/brand/dashboard${q}`, { method: "GET" }) as NextRequest
  );
}

beforeEach(() => {
  mocks.state.user = { id: "brand-1" };
  mocks.state.role = "BRAND";
  mocks.state.rpcResult = { data: { totals: {} }, error: null };
  mocks.state.rpcCalls = [];
});

describe("GET /api/brand/dashboard", () => {
  it("401s when unauthenticated", async () => {
    mocks.state.user = null;
    const res = await call();
    expect(res.status).toBe(401);
    expect(mocks.state.rpcCalls).toHaveLength(0);
  });

  it("403s for non-brand roles", async () => {
    mocks.state.role = "USER";
    const res = await call();
    expect(res.status).toBe(403);
    expect(mocks.state.rpcCalls).toHaveLength(0);
  });

  it("allows ADMIN (RPC guard parity)", async () => {
    mocks.state.role = "ADMIN";
    const res = await call();
    expect(res.status).toBe(200);
    expect(mocks.state.rpcCalls).toHaveLength(1);
  });

  it("rejects unknown ranges with 400", async () => {
    const res = await call("?range=d999");
    expect(res.status).toBe(400);
    expect(mocks.state.rpcCalls).toHaveLength(0);
  });

  it("calls brand_dashboard_stats with d30 by default", async () => {
    const res = await call();
    expect(res.status).toBe(200);
    expect(mocks.state.rpcCalls[0].fn).toBe("brand_dashboard_stats");
    const args = mocks.state.rpcCalls[0].args;
    expect(args.p_user_id).toBe("brand-1");
    const since = Date.parse(args.p_since as string);
    expect(Number.isFinite(since)).toBe(true);
    const days = (Date.now() - since) / 86_400_000;
    expect(days).toBeGreaterThan(29);
    expect(days).toBeLessThan(31);
  });

  it("maps d7/d90 to the right window", async () => {
    await call("?range=d7");
    const d7 = (Date.now() - Date.parse(mocks.state.rpcCalls[0].args.p_since as string)) / 86_400_000;
    expect(d7).toBeGreaterThan(6);
    expect(d7).toBeLessThan(8);
    await call("?range=d90");
    const d90 = (Date.now() - Date.parse(mocks.state.rpcCalls[1].args.p_since as string)) / 86_400_000;
    expect(d90).toBeGreaterThan(89);
    expect(d90).toBeLessThan(91);
  });

  it("returns 500 when the RPC fails", async () => {
    mocks.state.rpcResult = { data: null, error: { message: "boom" } };
    const res = await call();
    expect(res.status).toBe(500);
  });

  it("returns 404 when the RPC returns no data", async () => {
    mocks.state.rpcResult = { data: null, error: null };
    const res = await call();
    expect(res.status).toBe(404);
  });

  it("returns the dashboard payload on success", async () => {
    const res = await call("?range=d30");
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.range).toBe("d30");
    expect(json.dashboard).toEqual({ totals: {} });
  });
});
