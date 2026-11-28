import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  const state = {
    user: { plan: "GOLD" } as any,
    tables: [] as string[],
    rpcs: [] as Array<{ fn: string; args: any }>,
    rpcReply: { ok: true, data: { allowance: null } } as any,
    rpcError: null as any,
    auditHelperCalls: [] as any[],
  };
  return {
    state,
    admin: {
      from: (table: string) => {
        state.tables.push(table);
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: state.user, error: null }),
            }),
          }),
        };
      },
      rpc: async (fn: string, args: any) => {
        state.rpcs.push({ fn, args });
        return { data: state.rpcReply, error: state.rpcError };
      },
    },
  };
});

vi.mock("@/lib/session", () => ({
  requireAdminWithRateLimit: vi.fn(async () => ({ user: { id: "admin-1" } })),
}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => h.admin }));
vi.mock("@/lib/audit", () => ({
  extractClientIp: () => "203.0.113.7",
  logAdminAction: vi.fn(async (input: any) => {
    h.state.auditHelperCalls.push(input);
  }),
}));

import { GET, PATCH } from "./route";

const USER_ID = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";

function get(): Promise<Response> {
  return GET(
    new Request(`http://localhost/api/users/${USER_ID}/moderation`) as any,
    { params: Promise.resolve({ id: USER_ID }) },
  ) as Promise<Response>;
}

function patch(body: unknown): Promise<Response> {
  return PATCH(
    new Request(`http://localhost/api/users/${USER_ID}/moderation`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }) as any,
    { params: Promise.resolve({ id: USER_ID }) },
  ) as Promise<Response>;
}

beforeEach(() => {
  h.state.user = { plan: "GOLD" };
  h.state.tables = [];
  h.state.rpcs = [];
  h.state.rpcReply = { ok: true, data: { allowance: null } };
  h.state.rpcError = null;
  h.state.auditHelperCalls = [];
});

describe("GET /api/users/[id]/moderation", () => {
  it("passes the plan's monthly limit and the daily limit to the RPC", async () => {
    const res = await get();

    expect(res.status).toBe(200);
    expect(h.state.rpcs).toHaveLength(1);
    const [{ fn, args }] = h.state.rpcs;
    expect(fn).toBe("admin_creator_trust");
    expect(args).toEqual({ p_user_id: USER_ID, p_plan_limit: 60, p_daily_limit: 20 });
  });

  it("falls back to the FREE limit for a missing user", async () => {
    h.state.user = null;
    await get();
    expect(h.state.rpcs[0].args.p_plan_limit).toBe(4);
  });

  it("500s a failed read", async () => {
    h.state.rpcError = { message: "boom" };
    expect((await get()).status).toBe(500);
  });
});

describe("PATCH /api/users/[id]/moderation", () => {
  it("requires a reason before calling anything", async () => {
    const res = await patch({ action: "grant" });

    expect(res.status).toBe(400);
    expect(h.state.rpcs).toEqual([]);
    expect(h.state.tables).toEqual([]);
  });

  it("rejects an unknown action", async () => {
    const res = await patch({ action: "ban", reason: "because" });
    expect(res.status).toBe(400);
    expect(h.state.rpcs).toEqual([]);
  });

  it("rejects an extend-hold without a valid duration", async () => {
    for (const days of [undefined, 0, 1.5, 3661, "30"]) {
      const res = await patch({ action: "extend-hold", reason: "incident", days });
      expect(res.status).toBe(400);
    }
    expect(h.state.rpcs).toEqual([]);
  });

  it("sends the action through the single trust RPC and writes no audit row itself", async () => {
    const res = await patch({ action: "grant", reason: "  Verified creator  " });

    expect(res.status).toBe(200);
    expect(h.state.rpcs).toHaveLength(1);
    const [{ fn, args }] = h.state.rpcs;
    expect(fn).toBe("admin_set_creator_trust");
    expect(args.p_admin_id).toBe("admin-1");
    expect(args.p_user_id).toBe(USER_ID);
    expect(args.p_action).toBe("grant");
    expect(args.p_reason).toBe("Verified creator");
    expect(args.p_days).toBeNull();
    expect(args.p_ip).toBe("203.0.113.7");
    expect(args.p_request_id).toMatch(/^[0-9a-f-]{36}$/);

    // The RPC journals the audit row in the same transaction.
    expect(h.state.auditHelperCalls).toEqual([]);
    expect(h.state.tables).not.toContain("admin_audit_log");
  });

  it("passes the duration for an extend-hold", async () => {
    await patch({ action: "extend-hold", reason: "incident", days: 30 });
    expect(h.state.rpcs[0].args.p_days).toBe(30);
  });

  it("409s lift-hold when there is no live hold", async () => {
    h.state.rpcReply = { ok: false, error: "NO_HOLD" };
    const res = await patch({ action: "lift-hold", reason: "appeal granted" });
    expect(res.status).toBe(409);
  });

  it("404s a creator that no longer exists", async () => {
    h.state.rpcReply = { ok: false, error: "NOT_FOUND" };
    const res = await patch({ action: "revoke", reason: "abuse" });
    expect(res.status).toBe(404);
  });

  it("500s an unrecognised RPC failure instead of reporting success", async () => {
    h.state.rpcReply = { ok: false, error: "SOMETHING_NEW" };
    const res = await patch({ action: "grant", reason: "why not" });
    expect(res.status).toBe(500);
  });
});
